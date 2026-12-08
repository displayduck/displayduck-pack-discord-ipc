import { signal, Widget, type WritableSignal, type WidgetConfigValues, type WidgetEventDetail } from '@displayduck/base';
import { ipcTransportEndpointExists } from '@displayduck/ipc';
import { Client, RPCEvents, type Subscription } from './lib';
import type {
  DiscordParticipant,
  DiscordRawVoiceState,
  DiscordSelectedVoiceChannel,
  DiscordSpeakingEventPayload,
  DiscordStoredToken,
  DiscordVoiceChannelSelectPayload,
  DiscordWidgetState,
} from './lib';

type DiscordIpcConfig = WidgetConfigValues & {
  clientId?: string;
  redirectUri?: string;
  autoHide?: boolean;
  showNames?: boolean;
  alignment?: string;
  participantSize?: string;
  shadow?: boolean;
};

const DEFAULT_DISCORD_REDIRECT_URI = 'http://localhost';
const DISCORD_SCOPES = ['rpc', 'rpc.voice.read', 'rpc.voice.write'] as const;
const DISCORD_IPC_BUILDS = ['discord-ipc', 'discord-canary-ipc', 'discord-ptb-ipc'] as const;
const SPEAKING_TIMEOUT_MS = 1000;
const SPEAKING_WATCHDOG_INTERVAL_MS = 500;
const VOICE_POLL_INTERVAL_MS = 3000;
const RECONNECT_BASE_MS = 5000;
const RECONNECT_MAX_MS = 30000;
const RECONNECT_JITTER_MS = 750;
const DISCORD_STATUS_CACHE_MS = 2500;
// A single voice-state poll can time out simply because Discord was briefly
// busy (large channel, OS scheduling jitter) without the IPC connection
// actually being lost -- a real disconnect is already handled separately via
// the client's own 'disconnected' event (see bindClient). Only escalate to a
// full disconnect/reconnect after several consecutive poll failures.
const MAX_VOICE_STATE_FAILURE_STREAK = 3;

let discordStatusCache: { running: boolean; expiresAt: number } | null = null;
let discordStatusProbe: Promise<boolean> | null = null;

// Each widget instance now runs in its own isolated Worker (no shared
// globalThis realm to broker a Client through anymore -- see the old
// globalThis.__displayduckDiscordClients hack this replaces). Every
// instance just creates and owns its own Client; Rust's session-id-based
// ref-counting in ipc.rs (sessionId is a deterministic hash of clientId +
// endpoint, see lib/ipc.ts's getSharedSessionId) already provides the
// actual IPC-pipe sharing across concurrent attaches, no pack-side
// coordination needed.

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return Boolean(value) && typeof value === 'object';
};

const readString = (value: unknown): string => {
  return typeof value === 'string' ? value.trim() : '';
};

const readBoolean = (value: unknown): boolean => {
  return value === true;
};

const avatarExtension = (hash: string): 'gif' | 'png' => {
  return hash.startsWith('a_') ? 'gif' : 'png';
};

const toAvatarUrl = (path: string, hash: string): string | undefined => {
  const normalizedHash = readString(hash);
  if (!normalizedHash) {
    return undefined;
  }

  return `https://cdn.discordapp.com/${path}/${normalizedHash}.${avatarExtension(normalizedHash)}?size=128`;
};

// `navigator` isn't in the worker's stripped-globals allowlist (its
// sendBeacon is a real, if minor, unmediated network capability, so it's
// not something pack code gets to keep) -- there's no OS-platform check
// left to gate on, so build both Windows pipe and Unix socket candidates
// unconditionally. ipcTransportEndpointExists() on the wrong platform's
// paths just resolves false quickly; it's a cheap existence check either
// way, not a real connection attempt.
const getDiscordIpcEndpoints = (): string[] => {
  const endpoints: string[] = [];
  for (const build of DISCORD_IPC_BUILDS) {
    for (let index = 0; index < 10; index += 1) {
      endpoints.push(`\\\\.\\pipe\\${build}-${index}`, `/tmp/${build}-${index}`);
    }
  }
  return endpoints;
};

export class DisplayDuckWidget extends Widget<DiscordIpcConfig> {
  private readonly state: WritableSignal<DiscordWidgetState> = signal<DiscordWidgetState>({
    message: 'Waiting for Discord authorization.',
    authenticated: false,
    participants: [],
    isLoading: false,
    authorizationRequired: false,
    retryAvailable: false,
    hideableDisconnect: false,
    clientId: '',
  });

  private client: Client | null = null;
  private clientListenerCleanups: Array<() => void> = [];
  private subscriptions: Subscription[] = [];
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private speakingWatchdog: ReturnType<typeof setInterval> | null = null;
  private voicePollTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempts = 0;
  private runId = 0;
  private selectedChannelId = '';
  private readonly liveSpeaking = new Map<string, { speaking: boolean; lastSpokeAt: number }>();
  private voiceStateFailureStreak = 0;
  private voiceStateRefreshInFlight: Promise<void> | null = null;
  private voiceStateRefreshQueued = false;
  // Ground truth for who is currently on the call and their per-participant
  // state (mute/deaf/avatar/name/speaking). The `state` signal only carries
  // enough to decide which top-level template branch is showing
  // (disconnected-view vs participants-view) -- it does not track individual
  // participants once the grid exists. Steady-state joins/leaves/field
  // changes are applied directly to the DOM (see reconcileParticipants) so a
  // signal write -- and the full-template rebuild that follows it -- only
  // happens for that rare top-level view transition, never for routine call
  // activity.
  private readonly participantsById = new Map<string, DiscordParticipant>();
  private participantOrder: string[] = [];

  public afterRender(): void {
    // A full template render just rebuilt the grid from `state().participants`
    // (or removed it entirely). Re-sync the ground-truth store to match
    // exactly what is now in the DOM so future joins/leaves/field changes can
    // be reconciled in place from an accurate baseline.
    const rendered = this.state().participants;
    this.participantsById.clear();
    this.participantOrder = rendered.map((participant) => participant.id);
    for (const participant of rendered) {
      this.participantsById.set(participant.id, participant);
      this.patchParticipantSpeaking(
        participant.id,
        this.liveSpeaking.get(participant.id)?.speaking ?? participant.speaking,
      );
    }
  }

  public onInit(): void {
    this.state.update((current) => ({ ...current, clientId: this.clientId() }));

    this.on('click', '#login-btn', () => {
      if (this.state().isLoading) {
        return;
      }

      if (this.state().authorizationRequired) {
        void this.authorize();
        return;
      }

      void this.syncSession('Connecting to Discord...');
    });

    this.on('click', '[data-participant-id]', (detail: WidgetEventDetail) => {
      const participantId = (detail.dataset['participantId'] ?? '').trim();
      if (!participantId || this.state().isLoading) {
        return;
      }

      void this.toggleParticipantMute(participantId);
    });

    void this.initialize();
  }

  public onUpdate(_payload: Record<string, unknown>): void {
    // this.config is already live by the time onUpdate fires; a full
    // render happens unconditionally right after this returns regardless
    // of whether anything here changes (see afterRender(), which
    // re-applies liveSpeaking onto that fresh render so a settings-only
    // update -- e.g. alignment, showNames -- doesn't visually revert any
    // in-flight speaking indicator).
    const nextClientId = this.clientId();
    if (nextClientId === this.state().clientId) {
      return;
    }

    this.invalidateRun();
    this.stopSpeakingWatchdog();
    this.stopVoicePolling();
    this.cancelReconnect();
    this.liveSpeaking.clear();
    this.voiceStateFailureStreak = 0;
    void this.destroyClient();

    this.patchState({
      clientId: nextClientId,
      authenticated: false,
      participants: [],
      authorizationRequired: false,
      retryAvailable: false,
      hideableDisconnect: false,
      message: nextClientId
        ? 'Client changed. Reconnecting to Discord.'
        : 'Set a Discord client ID to begin authorization.',
      isLoading: false,
    });

    void this.syncSession('Connecting to Discord...');
  }

  public onDestroy(): void {
    this.invalidateRun();
    this.stopSpeakingWatchdog();
    this.stopVoicePolling();
    this.cancelReconnect();
    this.liveSpeaking.clear();
    this.voiceStateFailureStreak = 0;
    void this.destroyClient();
  }

  private async initialize(): Promise<void> {
    await this.syncSession('Connecting to Discord...');
  }

  private async syncSession(message: string): Promise<void> {
    const clientId = this.state().clientId;
    if (!clientId) {
      this.patchState({
        message: 'Set a Discord client ID to begin authorization.',
        authenticated: false,
        participants: [],
        authorizationRequired: false,
        retryAvailable: false,
        hideableDisconnect: false,
        isLoading: false,
      });
      return;
    }

    const runId = this.beginRun();
    this.setBusy(true, message);
    this.cancelReconnect();

    try {
      const client = await this.ensureConnected(clientId);
      if (!this.isCurrentRun(runId)) return;

      const storedToken = await this.readStoredToken(clientId);
      if (client.isAuthenticated()) {
        await this.handleAuthenticated(client);
        return;
      }

      if (!storedToken?.accessToken) {
        this.requireAuthorization('Waiting for Discord authorization.');
        return;
      }

      if (await this.restoreStoredSession(client, storedToken)) {
        if (!this.isCurrentRun(runId)) return;
        await this.handleAuthenticated(client);
      }
    } catch (error) {
      if (!this.isCurrentRun(runId)) return;

      const isRunning = await this.isDiscordRunning();
      this.disconnect(
        error,
        isRunning ? 'Could not connect to Discord.' : 'Discord is not running.',
        isRunning,
      );
    } finally {
      if (this.isCurrentRun(runId)) {
        this.setBusy(false);
      }
    }
  }

  private async authorize(): Promise<void> {
    const clientId = this.state().clientId;
    const redirectUri = this.redirectUri();
    if (!clientId) {
      this.patchState({
        message: 'Set a Discord client ID to begin authorization.',
        isLoading: false,
        authorizationRequired: false,
      });
      return;
    }

    const runId = this.beginRun();
    this.setBusy(true, 'Awaiting authorization in Discord client...');
    this.cancelReconnect();

    try {
      const client = await this.ensureConnected(clientId);
      if (!this.isCurrentRun(runId)) return;

      await client.login({
        clientId,
        redirectUri,
        scopes: [...DISCORD_SCOPES],
        prompt: 'consent',
      });

      if (!this.isCurrentRun(runId)) return;

      await this.persistClientTokens(clientId, client);
      await this.handleAuthenticated(client);
    } catch (error) {
      if (!this.isCurrentRun(runId)) return;

      if (this.shouldInvalidateToken(error)) {
        await this.clearStoredToken(clientId);
      }

      this.requireAuthorization(this.formatError(error, 'Discord authorization failed.'));
    } finally {
      if (this.isCurrentRun(runId)) {
        this.setBusy(false);
      }
    }
  }

  private async ensureConnected(clientId: string): Promise<Client> {
    if (this.client?.clientId === clientId) {
      await this.client.connect(clientId);
      return this.client;
    }

    await this.destroyClient();

    const client = new Client({
      httpRequest: (method, url, options) => this.network.request(url, { method, ...options }),
    });
    this.client = client;
    this.selectedChannelId = '';
    this.bindClient(client);
    try {
      await client.connect(clientId);
      return client;
    } catch (error) {
      await this.destroyClient();
      throw error;
    }
  }

  private bindClient(client: Client): void {
    this.unbindClientListeners();

    const onDisconnected = (error: unknown) => {
      if (this.client !== client) {
        return;
      }

      this.selectedChannelId = '';
      this.stopSpeakingWatchdog();
      this.stopVoicePolling();
      void this.clearSubscriptions(false);
      this.disconnect(error, 'Lost connection to Discord.', true);
    };

    const refreshVoiceState = () => {
      if (this.client !== client || !this.state().authenticated) {
        return;
      }
      void this.refreshVoiceState();
    };

    const onVoiceChannelSelect = (_payload?: DiscordVoiceChannelSelectPayload) => {
      refreshVoiceState();
    };
    const onVoiceStateCreate = () => refreshVoiceState();
    const onVoiceStateUpdate = () => refreshVoiceState();
    const onVoiceStateDelete = () => refreshVoiceState();
    const onSpeakingStart = (payload?: DiscordSpeakingEventPayload) => {
      this.applySpeaking(this.extractUserId(payload), true);
    };
    const onSpeakingStop = (payload?: DiscordSpeakingEventPayload) => {
      this.applySpeaking(this.extractUserId(payload), false);
    };

    client.on('disconnected', onDisconnected);
    client.on(RPCEvents.VOICE_CHANNEL_SELECT, onVoiceChannelSelect);
    client.on(RPCEvents.VOICE_STATE_CREATE, onVoiceStateCreate);
    client.on(RPCEvents.VOICE_STATE_UPDATE, onVoiceStateUpdate);
    client.on(RPCEvents.VOICE_STATE_DELETE, onVoiceStateDelete);
    client.on(RPCEvents.SPEAKING_START, onSpeakingStart);
    client.on(RPCEvents.SPEAKING_STOP, onSpeakingStop);

    this.clientListenerCleanups = [
      () => client.off('disconnected', onDisconnected),
      () => client.off(RPCEvents.VOICE_CHANNEL_SELECT, onVoiceChannelSelect),
      () => client.off(RPCEvents.VOICE_STATE_CREATE, onVoiceStateCreate),
      () => client.off(RPCEvents.VOICE_STATE_UPDATE, onVoiceStateUpdate),
      () => client.off(RPCEvents.VOICE_STATE_DELETE, onVoiceStateDelete),
      () => client.off(RPCEvents.SPEAKING_START, onSpeakingStart),
      () => client.off(RPCEvents.SPEAKING_STOP, onSpeakingStop),
    ];
  }

  private unbindClientListeners(): void {
    for (const cleanup of this.clientListenerCleanups) {
      cleanup();
    }
    this.clientListenerCleanups = [];
  }

  private async restoreStoredSession(client: Client, token: DiscordStoredToken): Promise<boolean> {
    const clientId = this.state().clientId;
    if (!clientId) {
      return false;
    }

    try {
      await client.authenticate({
        clientId,
        accessToken: token.accessToken,
        refreshToken: token.refreshToken,
      });
      await this.persistClientTokens(clientId, client);
      return true;
    } catch (error) {
      if (!this.shouldInvalidateToken(error)) {
        this.disconnect(error, 'Could not restore session.', true);
        return false;
      }
    }

    if (token.refreshToken) {
      try {
        const refreshed = await client.refreshOAuthToken({
          clientId,
          refreshToken: token.refreshToken,
        });

        if (refreshed?.access_token) {
          const nextRefreshToken = refreshed.refresh_token ?? token.refreshToken;
          await client.authenticate({
            clientId,
            accessToken: refreshed.access_token,
            refreshToken: nextRefreshToken,
          });
          await this.persistToken(clientId, {
            accessToken: refreshed.access_token,
            refreshToken: nextRefreshToken,
          });
          return true;
        }
      } catch (error) {
        // fall through to re-authorization
      }
    }

    await this.clearStoredToken(clientId);
    this.requireAuthorization('Saved authorization expired. Please authorize again.');
    return false;
  }

  private async handleAuthenticated(client: Client): Promise<void> {
    this.reconnectAttempts = 0;
    this.voiceStateFailureStreak = 0;
    this.cancelReconnect();
    this.patchState({
      authenticated: true,
      authorizationRequired: false,
      retryAvailable: false,
      hideableDisconnect: false,
      message: 'Loading voice state...',
    });

    await this.refreshVoiceState();
    await this.subscribeToVoiceEvents();
    this.startSpeakingWatchdog();
    this.startVoicePolling();
  }

  private async subscribeToVoiceEvents(): Promise<void> {
    const client = this.client;
    if (!client) {
      return;
    }

    await this.clearSubscriptions();

    this.subscriptions.push(
      await client.subscribe(RPCEvents.VOICE_CHANNEL_SELECT),
    );

    if (!this.selectedChannelId) {
      return;
    }

    const args = { channel_id: this.selectedChannelId };
    for (const eventName of [
      RPCEvents.VOICE_STATE_CREATE,
      RPCEvents.VOICE_STATE_UPDATE,
      RPCEvents.VOICE_STATE_DELETE,
      RPCEvents.SPEAKING_START,
      RPCEvents.SPEAKING_STOP,
    ]) {
      this.subscriptions.push(await client.subscribe(eventName, args));
    }
  }

  private async clearSubscriptions(unsubscribe = true): Promise<void> {
    const subscriptions = this.subscriptions.splice(0, this.subscriptions.length);
    if (!unsubscribe) {
      return;
    }

    await Promise.all(
      subscriptions.map((subscription) => subscription.unsubscribe().catch(() => undefined)),
    );
  }

  private async refreshVoiceState(): Promise<void> {
    // Voice-state change events (create/update/delete/select) can arrive in
    // quick bursts -- e.g. several participants' mute state changing near-
    // simultaneously -- and each independently asks for a refresh. Without
    // coalescing this fires one concurrent GET_SELECTED_VOICE_CHANNEL request
    // per event, which under load is exactly what pushes individual requests
    // past their timeout. Collapse bursts into one in-flight request plus at
    // most one trailing follow-up.
    if (this.voiceStateRefreshInFlight) {
      this.voiceStateRefreshQueued = true;
      return this.voiceStateRefreshInFlight;
    }

    this.voiceStateRefreshInFlight = this.performVoiceStateRefresh().finally(() => {
      this.voiceStateRefreshInFlight = null;
      if (this.voiceStateRefreshQueued) {
        this.voiceStateRefreshQueued = false;
        void this.refreshVoiceState();
      }
    });

    return this.voiceStateRefreshInFlight;
  }

  private async performVoiceStateRefresh(): Promise<void> {
    const client = this.client;
    if (!client) {
      return;
    }

    let channel: DiscordSelectedVoiceChannel = null;
    try {
      channel = await client.getSelectedVoiceChannel() as DiscordSelectedVoiceChannel;
    } catch (error) {
      if (this.client !== client) {
        return;
      }

      this.voiceStateFailureStreak += 1;
      if (this.voiceStateFailureStreak < MAX_VOICE_STATE_FAILURE_STREAK) {
        // Transient hiccup -- the next poll tick (or the next voice-state
        // event) will try again without disturbing the visible widget state.
        return;
      }

      this.disconnect(error, 'Failed to read the current voice channel.', true);
      return;
    }

    this.voiceStateFailureStreak = 0;

    if (this.client !== client) {
      return;
    }

    const nextChannelId = readString(channel?.id);
    if (nextChannelId !== this.selectedChannelId) {
      this.selectedChannelId = nextChannelId;
      await this.subscribeToVoiceEvents();
    }

    // Ground truth (participantsById), not the state signal, is the source
    // of "who do we currently know about" -- it stays accurate across
    // in-place reconciliations that never touch the signal.
    const now = Date.now();
    const participants = Array.isArray(channel?.voice_states)
      ? channel.voice_states
          .map((voiceState) => this.normalizeParticipant(voiceState, this.participantsById.get(readString(isRecord(voiceState?.user) ? voiceState.user.id : undefined)), now, channel))
          .filter((participant): participant is DiscordParticipant => Boolean(participant))
          .sort((left, right) => this.participantName(left).localeCompare(this.participantName(right)))
      : [];
    const visibleParticipants = participants.some((participant) => participant.isSelf) ? participants : [];

    const visibleIds = new Set(visibleParticipants.map((participant) => participant.id));
    for (const userId of this.liveSpeaking.keys()) {
      if (!visibleIds.has(userId)) {
        this.liveSpeaking.delete(userId);
      }
    }

    // Ground truth (participantsById/participantOrder), always kept in
    // sync with what's about to render -- a worker render is a fire-and-
    // forget postMessage of the whole grid's HTML, not a hand-patched DOM
    // diff, so there's no more "steady state, skip the signal write" path
    // to special-case (see patchParticipantSpeaking() below for the one
    // update frequent enough to still bypass a full render).
    this.participantsById.clear();
    for (const participant of visibleParticipants) {
      this.participantsById.set(participant.id, participant);
    }
    this.participantOrder = visibleParticipants.map((participant) => participant.id);

    this.patchState({
      authenticated: true,
      authorizationRequired: false,
      retryAvailable: false,
      hideableDisconnect: false,
      participants: visibleParticipants,
      message: visibleParticipants.length > 0 ? '' : 'No active voice call or channel found.',
    });
  }


  private normalizeParticipant(
    raw: DiscordRawVoiceState,
    existing: DiscordParticipant | undefined,
    now: number,
    channel: DiscordSelectedVoiceChannel,
  ): DiscordParticipant | null {
    const user = isRecord(raw.user)
      ? raw.user
      : (isRecord(raw.member) && isRecord(raw.member.user) ? raw.member.user : null);
    const userId = readString(user?.id);
    if (!userId) {
      return null;
    }

    const member = isRecord(raw.member) ? raw.member : null;
    const voiceState = isRecord(raw.voice_state) ? raw.voice_state : null;
    const nick = readString(raw.nick || member?.nick || (isRecord(voiceState?.member) ? voiceState.member.nick : undefined)) || undefined;
    const username = readString(user?.global_name) || readString(user?.username) || '?';
    const guildId = readString(
      voiceState?.guild_id
      || member?.guild_id
      || raw.guild_id
      || channel?.guild_id,
    );
    const memberAvatarHash = readString(
      member?.avatar
      || raw.guild_avatar
      || raw.avatar
      || (isRecord(voiceState?.member) ? voiceState.member.avatar : undefined),
    );
    const userAvatarHash = readString(user?.avatar);
    const liveSpeaking = this.liveSpeaking.get(userId);
    const speaking = typeof raw.speaking === 'boolean'
      ? raw.speaking
      : (liveSpeaking?.speaking ?? existing?.speaking ?? false);
    const lastSpokeAt = speaking
      ? (liveSpeaking?.lastSpokeAt ?? existing?.lastSpokeAt ?? now)
      : (liveSpeaking?.lastSpokeAt ?? existing?.lastSpokeAt ?? 0);
    this.liveSpeaking.set(userId, { speaking, lastSpokeAt });

    return {
      id: userId,
      username,
      nick,
      mute: {
        user: readBoolean(raw.mute),
        server: readBoolean(voiceState?.mute) || readBoolean(raw.server_mute),
        self: readBoolean(voiceState?.self_mute) || readBoolean(raw.self_mute),
      },
      deaf: {
        server: readBoolean(voiceState?.deaf) || readBoolean(raw.server_deaf),
        self: readBoolean(voiceState?.self_deaf) || readBoolean(raw.self_deaf),
      },
      speaking,
      isSelf: userId === this.currentUserId(),
      serverAvatar: guildId && memberAvatarHash
        ? toAvatarUrl(`guilds/${guildId}/users/${userId}/avatars`, memberAvatarHash)
        : undefined,
      avatar: userAvatarHash ? toAvatarUrl(`avatars/${userId}`, userAvatarHash) : undefined,
      lastSpokeAt,
    };
  }

  private applySpeaking(userId: string, speaking: boolean): void {
    if (!userId) {
      return;
    }

    const participant = this.participantsById.get(userId);
    const existingSpeaking = this.liveSpeaking.get(userId);
    if (!participant || existingSpeaking?.speaking === speaking) {
      return;
    }

    const lastSpokeAt = speaking
      ? Date.now()
      : (existingSpeaking?.lastSpokeAt ?? participant.lastSpokeAt);
    this.liveSpeaking.set(userId, { speaking, lastSpokeAt });
    this.patchParticipantSpeaking(userId, speaking);
  }

  // Speaking toggles fire far more often than anything else here (multiple
  // times/sec with several simultaneous speakers) -- this stays a direct
  // fire-and-forget DOM-proxy write instead of going through the
  // `participants` signal/template, so it doesn't force a full grid
  // re-render on every flicker. liveSpeaking (not this write) is what a
  // future real render reads to get the correct initial class -- see
  // normalizeParticipant().
  private patchParticipantSpeaking(userId: string, speaking: boolean): void {
    this.dom.query(`[data-participant-id="${userId}"] .avatar`).toggleClass('speaking', speaking);
  }

  private async toggleParticipantMute(userId: string): Promise<void> {
    const client = this.client;
    const participant = this.participantsById.get(userId);
    if (!client || !participant) {
      return;
    }

    try {
      await client.setUserVoiceSettings(userId, { mute: !participant.mute.user });
      await this.refreshVoiceState();
    } catch (error) {
      // A failed mute toggle (e.g. one slow RPC round-trip) isn't evidence the
      // connection itself is gone -- that's already handled via the client's
      // 'disconnected' event. Just leave the toggle un-applied; the user can
      // retry the click.
      console.warn('[discord-ipc] Failed to update voice settings.', error);
    }
  }

  private startSpeakingWatchdog(): void {
    if (this.speakingWatchdog) {
      return;
    }

    this.speakingWatchdog = setInterval(() => {
      const now = Date.now();
      for (const [userId, speakingState] of this.liveSpeaking) {
        if (!speakingState.speaking || now - speakingState.lastSpokeAt <= SPEAKING_TIMEOUT_MS) {
          continue;
        }

        this.liveSpeaking.set(userId, {
          speaking: false,
          lastSpokeAt: speakingState.lastSpokeAt,
        });
        this.patchParticipantSpeaking(userId, false);
      }
    }, SPEAKING_WATCHDOG_INTERVAL_MS);
  }

  private stopSpeakingWatchdog(): void {
    if (!this.speakingWatchdog) {
      return;
    }

    clearInterval(this.speakingWatchdog);
    this.speakingWatchdog = null;
  }

  private startVoicePolling(): void {
    if (this.voicePollTimer) {
      return;
    }

    this.voicePollTimer = setInterval(() => {
      if (!this.state().authenticated || this.state().authorizationRequired) {
        return;
      }

      void this.refreshVoiceState();
    }, VOICE_POLL_INTERVAL_MS);
  }

  private stopVoicePolling(): void {
    if (!this.voicePollTimer) {
      return;
    }

    clearInterval(this.voicePollTimer);
    this.voicePollTimer = null;
  }

  private disconnect(error: unknown, fallback: string, hideable: boolean): void {
    this.reconnectAttempts += 1;
    this.voiceStateFailureStreak = 0;
    this.stopSpeakingWatchdog();
    this.stopVoicePolling();
    this.liveSpeaking.clear();
    this.patchState({
      authenticated: false,
      participants: [],
      authorizationRequired: false,
      retryAvailable: true,
      hideableDisconnect: hideable,
      message: this.formatError(error, fallback),
    });
    this.scheduleReconnect();
  }

  private requireAuthorization(message: string): void {
    this.stopSpeakingWatchdog();
    this.stopVoicePolling();
    this.liveSpeaking.clear();
    this.patchState({
      authenticated: false,
      participants: [],
      authorizationRequired: true,
      retryAvailable: false,
      hideableDisconnect: false,
      isLoading: false,
      message,
    });
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer || !this.state().clientId || this.state().authorizationRequired) {
      return;
    }

    const runId = this.runId;
    const backoff = Math.min(
      RECONNECT_BASE_MS * (2 ** Math.min(Math.max(0, this.reconnectAttempts - 1), 4)),
      RECONNECT_MAX_MS,
    );
    const delay = backoff + Math.round(Math.random() * RECONNECT_JITTER_MS);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (runId !== this.runId || this.state().authenticated || this.state().authorizationRequired) {
        return;
      }
      void this.syncSession('Reconnecting to Discord...');
    }, delay);
  }

  private cancelReconnect(): void {
    if (!this.reconnectTimer) {
      return;
    }

    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = null;
  }

  private async destroyClient(): Promise<void> {
    const client = this.client;
    this.client = null;
    this.selectedChannelId = '';
    this.unbindClientListeners();
    await this.clearSubscriptions();

    if (!client) {
      return;
    }

    await client.destroy();
  }

  private currentUserId(): string {
    const user = this.client?.user;
    if (!isRecord(user)) {
      return '';
    }

    return readString(user.id);
  }

  private extractUserId(payload: DiscordSpeakingEventPayload | undefined): string {
    if (!payload) {
      return '';
    }

    if (readString(payload.user_id)) {
      return readString(payload.user_id);
    }

    if (isRecord(payload.user)) {
      return readString(payload.user.id);
    }

    return '';
  }

  public shadowsEnabled(): boolean {
    return Boolean(this.configValue('shadow', false));
  }

  public alignmentClass(): string {
    const alignment = this.configValue('alignment', 'top-left');
    return typeof alignment === 'string' && alignment.length > 0 ? alignment : 'top-left';
  }

  public participantGridSize(): number {
    const configuredSize = String(this.configValue('participantSize', 'default')).trim().toLowerCase();
    if (configuredSize.startsWith('small')) {
      return 1;
    }
    if (configuredSize.startsWith('large')) {
      return 3;
    }
    if (configuredSize.startsWith('xl')) {
      return 4;
    }
    if (configuredSize.startsWith('xxxl')) {
      return 6;
    }
    if (configuredSize.startsWith('xxl')) {
      return 5;
    }

    return 2;
  }

  public showWidget(): boolean {
    return !this.shouldAutoHide();
  }

  public showNames(): boolean {
    return Boolean(this.configValue('showNames', true));
  }

  public participantClasses(participant: DiscordParticipant): string {
    const classes: string[] = [];
    if (participant.isSelf) {
      classes.push('self');
    }
    if (this.hasStatusIcon(participant)) {
      classes.push('muted');
    }
    return classes.join(' ');
  }

  // The CSP's img-src doesn't allow arbitrary remote origins (only
  // data:/blob: beyond the app's own asset scheme), so a raw
  // https://cdn.discordapp.com/... URL would be silently blocked if used
  // directly as <img src>. Fetch it as a data: URL through the mediated
  // network capability instead (same reasoning as
  // pack_http_fetch_as_data_url's own doc comment), caching the result so
  // the (synchronous, can't await) template just reads whatever's cached
  // so far and the real fetch happens on the side.
  private readonly avatarDataUrls = new Map<string, string>();
  private readonly avatarFetchesInFlight = new Set<string>();

  public participantAvatarUrl(participant: DiscordParticipant): string {
    const remoteUrl = participant.serverAvatar || participant.avatar || '';
    if (!remoteUrl) {
      return '';
    }

    const cached = this.avatarDataUrls.get(remoteUrl);
    if (cached) {
      return cached;
    }

    this.fetchAvatarDataUrl(remoteUrl);
    return '';
  }

  private fetchAvatarDataUrl(remoteUrl: string): void {
    if (this.avatarFetchesInFlight.has(remoteUrl) || !this.permissions.has('network')) {
      return;
    }

    this.avatarFetchesInFlight.add(remoteUrl);
    this.network.fetchAsDataUrl(remoteUrl)
      .then((dataUrl) => {
        this.avatarDataUrls.set(remoteUrl, dataUrl);
        this.avatarFetchesInFlight.delete(remoteUrl);
        // patchState() no-ops on a patch that doesn't actually change any
        // field, so force a fresh signal reference directly to make the
        // now-cached avatar show up.
        this.state.update((state) => ({ ...state }));
      })
      .catch(() => {
        this.avatarFetchesInFlight.delete(remoteUrl);
      });
  }

  public participantInitials(participant: DiscordParticipant): string {
    return this.initials(participant.username);
  }

  public participantName(participant: DiscordParticipant): string {
    return participant.nick || participant.username;
  }

  public hasStatusIcon(participant: DiscordParticipant): boolean {
    return participant.deaf.self
      || participant.deaf.server
      || participant.mute.self
      || participant.mute.server
      || participant.mute.user;
  }

  public participantIsDeafened(participant: DiscordParticipant): boolean {
    return participant.deaf.self || participant.deaf.server;
  }

  private patchState(patch: Partial<DiscordWidgetState>): void {
    this.state.update((state) => {
      for (const [key, value] of Object.entries(patch) as Array<[keyof DiscordWidgetState, DiscordWidgetState[keyof DiscordWidgetState]]>) {
        if (state[key] !== value) {
          return { ...state, ...patch };
        }
      }

      return state;
    });
  }

  private setBusy(isLoading: boolean, message?: string): void {
    this.state.update((state) => {
      const nextMessage = message ?? state.message;
      if (state.isLoading === isLoading && state.message === nextMessage) {
        return state;
      }

      return {
        ...state,
        isLoading,
        message: nextMessage,
      };
    });
  }

  private beginRun(): number {
    this.runId += 1;
    return this.runId;
  }

  private invalidateRun(): void {
    this.runId += 1;
    this.setBusy(false);
  }

  private isCurrentRun(runId: number): boolean {
    return this.runId === runId;
  }

  private configValue<T>(key: string, fallback: T): T {
    return (this.config as Record<string, unknown>)[key] as T ?? fallback;
  }

  private clientId(): string {
    return String(this.configValue('clientId', '')).trim();
  }

  private redirectUri(): string {
    return String(this.configValue('redirectUri', DEFAULT_DISCORD_REDIRECT_URI)).trim() || DEFAULT_DISCORD_REDIRECT_URI;
  }

  private hasClientId(): boolean {
    return this.state().clientId.length > 0;
  }

  private shouldAutoHide(): boolean {
    if (!Boolean(this.configValue('autoHide', false)) || !this.hasClientId()) {
      return false;
    }

    const state = this.state();
    if (state.authorizationRequired || (state.retryAvailable && !state.hideableDisconnect)) {
      return false;
    }

    return this.state().participants.length === 0;
  }

  private async readStoredToken(clientId: string): Promise<DiscordStoredToken | null> {
    const raw = await this.storage.get(this.tokenStorageKey(clientId));
    if (!raw) {
      return null;
    }

    try {
      const parsed = JSON.parse(raw) as Partial<DiscordStoredToken>;
      const accessToken = readString(parsed.accessToken);
      const refreshToken = readString(parsed.refreshToken) || undefined;
      return accessToken ? { accessToken, refreshToken } : null;
    } catch {
      return null;
    }
  }

  private async persistClientTokens(clientId: string, client: Client): Promise<void> {
    const accessToken = readString(client.accessToken);
    if (!accessToken) {
      return;
    }

    const storedRefreshToken = (await this.readStoredToken(clientId))?.refreshToken;

    await this.persistToken(clientId, {
      accessToken,
      refreshToken: readString(client.refreshToken) || storedRefreshToken,
    });
  }

  private async persistToken(clientId: string, token: DiscordStoredToken): Promise<void> {
    await this.storage.set(this.tokenStorageKey(clientId), JSON.stringify(token));
  }

  private async clearStoredToken(clientId: string): Promise<void> {
    await this.storage.remove(this.tokenStorageKey(clientId));
  }

  private tokenStorageKey(clientId: string): string {
    return `token:${clientId}`;
  }

  private shouldInvalidateToken(error: unknown): boolean {
    if (!(error instanceof Error)) {
      return false;
    }
    const message = error.message.toLowerCase();
    return (
      message.includes('invalid access token') ||
      message.includes('invalid oauth2 access token') ||
      message.includes('authentication failed') ||
      message.includes('invalid_grant') ||
      message.includes('401')
    );
  }

  private async isDiscordRunning(): Promise<boolean> {
    if (discordStatusCache && discordStatusCache.expiresAt > Date.now()) {
      return discordStatusCache.running;
    }

    if (discordStatusProbe) {
      return discordStatusProbe;
    }

    discordStatusProbe = Promise.all(
      getDiscordIpcEndpoints().map((endpoint) =>
        ipcTransportEndpointExists(endpoint).catch(() => false)),
    ).then((checks) => {
      const running = checks.some(Boolean);
      discordStatusCache = {
        running,
        expiresAt: Date.now() + DISCORD_STATUS_CACHE_MS,
      };
      return running;
    }).finally(() => {
      discordStatusProbe = null;
    });

    return discordStatusProbe;
  }

  private formatError(error: unknown, fallback: string): string {
    if (error instanceof Error) {
      if (error.message.includes('RPC_CONNECTION_TIMEOUT')) {
        return 'Connection to Discord timed out.';
      }
      if (error.message.includes('endpoint is not available')) {
        return 'Discord is not running, or IPC access is unavailable.';
      }
      if (error.message.toLowerCase().includes('invalid client')) {
        return 'Discord rejected the Client ID. Check that it is a valid Discord application Client ID.';
      }
      if (error.message.toLowerCase().includes('rpc request timed out')) {
        return `${error.message} Discord may be busy, disconnected, or refusing this application.`;
      }
      if (error.message.includes('Could not connect')) {
        return 'Could not connect to the Discord client.';
      }
      return error.message;
    }
    return fallback;
  }

  private initials(value: string): string {
    const tokens = value
      .split(/\s+/)
      .map((token) => token.trim())
      .filter(Boolean);

    if (tokens.length === 0) {
      return '?';
    }

    return tokens
      .slice(0, 2)
      .map((token) => token[0]?.toUpperCase() ?? '')
      .join('') || '?';
  }
}
