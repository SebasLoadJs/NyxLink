import type { SourceHealthSnapshotEvent, SourceHealthChangeEvent } from '../backends/NodeLinkContracts';
import { Node } from "../entities/Node";
import { Player } from "../entities/Player";
import { Track } from "../entities/Track";
import { Filters } from "../entities/Filters";
import { NodeState, PlayerLoop, TrackEndReason, NodeSortStrategy, TPartialTrackProperties } from "./types";
import type { AuroraEventOptions } from '../logging/AuroraEvents';
import type { OpenTelemetryOptions } from '../observability/OpenTelemetry';
import type { FailoverOptions } from '../nodes/NodeFailover';
import type { StorageAdapter } from '../database/StorageAdapter';
import type { BackendKind } from '../backends/BackendAdapter';
import type { TrackSnapshot } from '../tracks/TrackCodec';
import type { NodeRequirements } from '../nodes/NodeSelector';
import type { CircuitBreakerOptions } from '../nodes/NodeCircuitBreaker';

export interface IManagerEvents {
    extensionError: (name: string, error: import('../extensions/ExtensionHost').ExtensionLifecycleError) => void;
    debug: (message: string) => void;

    // Node Events
    nodeCreate: (node: Node) => void;
    nodeReady: (node: Node, payload: any) => void;
    nodeConnected: (node: Node) => void;
    nodeError: (node: Node, error: Error) => void;
    nodeReconnect: (node: Node) => void;
    nodeReconnecting: (node: Node, attempt: number) => void;
    nodeResume: (node: Node) => void;
    nodeDisconnect: (node: Node, code: number, reason: string) => void;
    nodeDestroy: (identifier: string) => void;
    nodeRaw: (node: Node, payload: any) => void;
    nodeStateChange: (node: Node, oldState: NodeState, newState: NodeState) => void;
    sourceHealthSnapshot: (node: Node, event: SourceHealthSnapshotEvent) => void;
    sourceHealthChange: (node: Node, event: SourceHealthChangeEvent) => void;

    // Player Events
    playerCreate: (player: Player) => void;
    playerDestroy: (player: Player, reason?: string) => void;
    playerUpdate: (player: Player, track: Track | null, payload: any) => void;
    playerSwitchedNode: (player: Player, oldNode: Node, newNode: Node) => void;
    playerConnecting: (player: Player) => void;
    playerConnected: (player: Player, payload?: any) => void;
    playerReady: (player: Player) => void;
    playerResuming: (player: Player) => void;
    playerResumed: (player: Player) => void;
    playerDisconnected: (player: Player) => void;
    playerReconnect: (player: Player, reason?: string) => void;
    playerCreated: (player: Player, payload?: any) => void;
    playerDestroyed: (player: Player, payload?: any) => void;
    playerConnectionStatus: (player: Player, status: string | boolean | undefined, payload?: any) => void;
    playerSeek: (player: Player, position: number, payload?: any) => void;
    playerPause: (player: Player, paused: boolean, payload?: any) => void;
    playerStop: (player: Player) => void;
    playerMoved: (player: Player, oldChannel: string, newChannel: string) => void;
    playerMuteChange: (player: Player, selfMute: boolean, serverMute: boolean) => void;
    playerDeafChange: (player: Player, selfDeaf: boolean, serverDeaf: boolean) => void;
    playerSuppressChange: (player: Player, suppress: boolean) => void;
    playerAutoPlaySet: (player: Player, autoPlay: boolean) => void;
    playerAutoLeaveSet: (player: Player, autoLeave: boolean) => void;
    playerChangedVolume: (player: Player, oldVolume: number, volume: number) => void;
    playerVolumeError: (player: Player, error: Error, volume: number) => void;
    playerChangedLoop: (player: Player, oldLoop: PlayerLoop, loop: PlayerLoop, oldLoopCount?: number, newLoopCount?: number) => void;
    playerTextChannelIdSet: (player: Player, oldChannel: string, newChannel: string) => void;
    playerVoiceChannelIdSet: (player: Player, oldChannel: string, newChannel: string) => void;
    playerNodeSet: (player: Player, oldNode: string, newNode: string) => void;
    playerRecoveryStarted: (player: Player) => void;
    playerRecoverySuccess: (player: Player) => void;
    playerRecoveryFailed: (player: Player) => void;
    /** Emitted after renewal or verification loses ownership of a guild. */
    guildOwnershipLost: (guildId: string, fencingToken: number, reason: string) => void;
    
    // Failover Events
    playersMoved: (players: Player[], oldNode: Node, newNode: Node) => void;
    playersOrphaned: (players: Player[], deadNode: Node) => void;
    playerNodeFailover: (player: Player, report: INodeFailoverReport) => void;
    
    // Player Triggered Events
    playerTriggeredPlay: (player: Player, track: Track) => void;
    playerTriggeredPause: (player: Player) => void;
    playerTriggeredResume: (player: Player) => void;
    playerTriggeredStop: (player: Player) => void;
    playerTriggeredSkip: (player: Player, oldTrack: Track | null, currentTrack: Track, position: number) => void;
    playerTriggeredSeek: (player: Player, position: number) => void;
    playerTriggeredShuffle: (player: Player, oldQueue: Record<string, any>, currentQueue: Track[]) => void;
    playerTriggeredBack: (player: Player, track: Track) => void;

    // Track Events
    trackStart: (player: Player, track: Track, metadata?: { playingQuality: number | null }) => void;
    trackEnd: (player: Player, track: Track, reason: TrackEndReason, payload?: any) => void;
    trackStuck: (player: Player, track: Track, threshold: number, payload?: any) => void;
    trackException: (player: Player, track: Track, exception: any, payload?: any) => void;
    sponsorBlockEvent: (player: Player, observation: import('../backends/SponsorBlockEvents').SponsorBlockObservation) => void;
    mixStart: (player: Player, mixId: string, track: Track, volume: number, payload?: any) => void;
    mixEnd: (player: Player, mixId: string, reason: string, payload?: any) => void;
    lyricsNotFound: (player: Player, payload?: any) => void;
    lyricsFound: (player: Player, payload?: any) => void;
    lyricsLine: (player: Player, payload?: any) => void;
    nodeLinkLyricsEvent: (player: Player, observation: import('../backends/NodeLinkLyricsEvents').NodeLinkLyricsObservation) => void;
    lavaLyricsEvent: (player: Player, observation: import('../backends/LavaLyricsContracts').LavaLyricsObservation) => void;

    // Queue Events
    queueAdd: (player: Player, tracks: Track | Track[]) => void;
    queueRemove: (player: Player, tracks: Track | Track[]) => void;
    queueMoveRange: (player: Player, tracks: Track[], fromIndex: number, toIndex: number) => void;
    queueRemoveRange: (player: Player, tracks: Track[], startIndex: number, endIndex: number) => void;
    queueDuplicate: (player: Player, tracks: Track[], index: number) => void;
    queueEnd: (player: Player, lastTrack?: Track) => void;

    // Other Events
    filtersUpdate: (player: Player, filters: Filters) => void;
    socketClosed: (player: Player, code: number, reason: string, byRemote: boolean, payload?: any) => void;
    voiceSessionChanged: (player: Player, oldSessionId: string | boolean, sessionId: string) => void;
    autoPlayed: (player: Player, track: Track, previousTrack: Track) => void;
    autoLeaved: (player: Player, lastTrack?: Track) => void;
    streamMetadata: (player: Player, payload?: any) => void;
    eternalBoxInfo: (player: Player, payload?: any) => void;
    eternalBoxJump: (player: Player, payload?: any) => void;
}

export type FailoverReasonCode = 'source-cleanup-failed' | 'intent-cancelled' | 'restart-rejected' | 'migration-error';
export interface INodeFailoverReport {
    source: string;
    target: string;
    status: 'in-progress' | 'recovered' | 'failed' | 'cancelled';
    positionMs?: number;
    reason?: string;
    reasonCode?: FailoverReasonCode;
    /** Remembered native controls that could not be sent to the destination. */
    suspendedFeatures?: readonly string[];
    /** A manual source-node preload must be requested again. */
    manualPreloadDiscarded?: boolean;
    /** Optional explicit mixer reconstruction; never claims seamless layer resume. */
    mixRecovery?: import('../players/MixRecovery').MixRecoveryReport;
}

export interface IManagerNodeConfig {
    readyTimeoutMs?: number;
    host: string;
    password: string;
    port: number;
    secure: boolean;
    identifier?: string;
    pathVersion?: string;
    retryDelay?: number;
    retryJitter?: number;
    retryAmount?: number;
    regions?: string[];
    priority?: number;
}

export interface IManagerOptionsConfig {
    recommendations?: import('../autoplay/RecommendationPreference').RecommendationPreferences;
    recommendationDiscovery?: import('../autoplay/RecommendationDiscovery').RecommendationDiscoveryOptions;
    /** Canonical Aurora logging; absent or silent means no output. */
    logging?: AuroraEventOptions;
    telemetry?: OpenTelemetryOptions;
    clientName?: string;
    userAgent?: string;
    noReplace?: boolean;
    resume?: boolean;
    resumeTimeout?: number;
    customFilters?: Record<string, string | IFilters>;
    defaultPlayer?: IDefaultPlayerOptions;
    voiceConnection?: IVoiceConnectionOptions;
    node?: INodeOptions;
    search?: ISearchOptions;
    queue?: IQueueOptions;
    sources?: ISourceOptions;
    spotify?: ISpotifyOptions;
    deezer?: IDeezerOptions;
    playerDestruction?: IPlayerDestructionOptions;
    trackHandling?: ITrackHandlingOptions;
    playerHealth?: IPlayerHealthOptions;
    trackPartial?: TPartialTrackProperties[];
    database?: {
        type: 'memory' | 'local' | 'external';
        adapter?: StorageAdapter;
        options?: any;
    };
}

export interface IDefaultPlayerOptions {
    volume?: number;
    autoPlay?: boolean;
    autoLeave?: boolean;
    selfDeaf?: boolean;
    selfMute?: boolean;
    loop?: "off" | "track" | "queue";
    historySize?: number;
}

export interface IVoiceConnectionOptions {
    timeout?: number;
    maxReconnectAttempts?: number;
    reconnectDelay?: number;
    autoReconnect?: boolean;
}

export interface INodeOptions {
    retryJitter?: number;
    recoveryConcurrency?: number;
    recoveryQueueLimit?: number;
    circuitBreaker?: CircuitBreakerOptions | false;
    failover?: FailoverOptions;
    mixRecovery?: import('../players/MixRecovery').MixRecoveryOptions;
    maxStatsAgeMs?: number;
    selectionStrategy?: NodeSortStrategy;
    retryDelay?: number;
    retryAmount?: number;
    avoidUnhealthyNodes?: boolean;
    maxCpuLoad?: number;
    maxMemoryUsage?: number;
    autoMovePlayers?: boolean;
    autoRebalance?: boolean;
}

export interface ISearchOptions {
    /** Share simultaneous backend requests; cancellation remains per caller. Default false. */
    deduplicate?: boolean;
    /** Explicit opt-in metadata fallback after direct destination resolution fails. */
    trackResolution?: import('../tracks/MetadataTrackResolver').MetadataResolutionOptions;
    /** Prefer nodes with fresh, healthy telemetry for recognized text-search sources. */
    sourceHealth?: boolean;
    timeoutMs?: number;
    fallbackPlatforms?: string[];
    cache?: { ttlMs: number; maxEntries?: number };
    resolver?: (query: ISearchQuery, node: Node) => Promise<IRESTLoadTracks | null>;
    defaultPlatform?: "youtube" | "youtubemusic" | "soundcloud" | "local";
    resultLimit?: number;
    playlistLoadLimit?: number;
}

export interface IQueueOptions {
    maxSize?: number | "unlimited";
    allowDuplicates?: boolean;
    historyLimit?: number;
}

export interface ISourceOptions {
    disabledSources?: string[];
}

export interface ISpotifyOptions {
    enabled?: boolean;
    clientId?: string;
    clientSecret?: string;
    accessToken?: string;
    accessTokenExpiresAt?: number;
    market?: string;
    limitLoadSearch?: number;
    limitLoadPlaylist?: number;
    limitLoadAlbum?: number;
    limitLoadArtist?: number;
    limitLoadPlaylistPage?: number;
    limitLoadAlbumPage?: number;
    limitLoadRecommendations?: number;
}

export interface IDeezerOptions {
    enabled?: boolean;
    maxSearchResults?: number;
    maxPlaylistTracks?: number;
    maxAlbumTracks?: number;
    maxArtistTracks?: number;
}

export interface IPlayerDestructionOptions {
    autoDestroyOnIdle?: boolean;
    idleTimeout?: number;
}

export interface ITrackHandlingOptions {
    autoSkipOnError?: boolean;
    skipStuckTracks?: boolean;
    trackStuckThreshold?: number;
    retryFailedTracks?: boolean;
    maxRetryAttempts?: number;
}

export interface IPlayerHealthOptions {
    checkInterval?: number;
    silenceTimeout?: number;
    maxStuckCount?: number;
    maxSilentCount?: number;
    autoRecover?: boolean;
    resumeDebounce?: number;
}

export interface IManagerConfig {
    nodes: IManagerNodeConfig[];
    options?: IManagerOptionsConfig;
    send?: (guildId: string, payload: any) => void;
}

export interface ISearchQuery {
    signal?: AbortSignal;
    query: string;
    source?: string;
    requester?: any;
    node?: string;
}

export interface INodeStats {
  players: number;
  playingPlayers: number;
  uptime: number;
  memory: {
    free: number;
    used: number;
    allocated: number;
    reservable: number;
  };
  cpu: {
    cores: number;
    systemLoad: number;
    lavalinkLoad: number;
  };
}

export interface INodeConnectionMetrics {
  speed?: {
    bps?: number;
    kbps?: number;
    mbps?: number;
  };
  downloadedBytes?: number;
  durationSeconds?: number;
  latencyMs?: number;
  endpoint?: {
    name?: string;
    url?: string;
    expectedSizeBytes?: number;
  };
  dns?: {
    isOnline?: boolean;
    host?: string;
    latencyMs?: number;
  };
  ping?: {
    host?: string;
    alive?: boolean;
    minMs?: number;
    avgMs?: number;
    maxMs?: number;
    packetLoss?: number;
  };
  network?: {
    isConnected?: boolean;
    connectionType?: string;
    ipAddress?: string;
    interfaceName?: string;
    dnsServers?: string[];
    gateway?: string;
  };
  timestamp?: number;
}

export interface INodeConnectionStatus {
  status: string;
  metrics: INodeConnectionMetrics;
}

export interface INode {
  host: string;
  port: number;
  identifier: string;
  password?: string;
  pathVersion?: string;
  retryDelay?: number;
  retryAmount?: number;
  regions?: string[];
  secure?: boolean;
  priority?: number;
}

export interface ITrackInfo {
    title: string;
    author: string;
    length: number;
    identifier: string;
    isSeekable: boolean;
    isStream: boolean;
    uri: string | null;
    artworkUrl?: string | null;
    isrc?: string | null;
    sourceName: string;
    position: number;
}

export interface ITrack {
    /** Native NodeLink batch-decode trailer, absent on standard Lavalink tracks. */
    details?: Array<string | null>;
    /** Native NodeLink decoded header flags (0–3). */
    messageFlags?: number;
    backend?: BackendKind;
    encoded: string;
    info: ITrackInfo;
    pluginInfo: Record<string, any>;
    userData: Record<string, any>;
}

export interface IPlayerState {
    time: number;
    position: number;
    connected: boolean;
    ping: number;
}

export interface IPlayerConfig {
    guildId: string;
    voiceChannelId: string;
    textChannelId?: string;
    node?: string;
    nodeSelection?: NodeRequirements;
    volume?: number;
    selfDeaf?: boolean;
    selfMute?: boolean;
    autoPlay?: boolean;
    autoLeave?: boolean;
    loop?: "off" | "track" | "queue";
    loopCount?: number;
    current?: TrackSnapshot | { encoded: string; requester: any; position?: number };
    queue?: Array<TrackSnapshot | { encoded: string; requester: any }>;
    previous?: Array<TrackSnapshot | { encoded: string; requester: any }>;
}

export interface IRESTOptions {
    guildId: string;
    data: any;
}

export interface IRESTLoadTracks {
    loadType: string;
    data: any;
}

export interface IRESTGetLyrics {
    text?: string;
    lines?: Array<{ timestamp: number; text: string }>;
}

export interface IRESTGetPlayers {
    guildId: string;
    track?: ITrack;
    volume: number;
    paused: boolean;
    state: {
        time: number;
        position: number;
        connected: boolean;
        ping: number;
    };
    filters: any;
    voice: {
        token: string;
        endpoint: string;
        sessionId: string;
        connected?: boolean;
        ping?: number;
    };
}

export interface IEqualizerBand {
    band: number;
    gain: number;
}

export interface IKaraoke {
    level?: number;
    monoLevel?: number;
    filterBand?: number;
    filterWidth?: number;
}

export interface ITimescale {
    speed?: number;
    pitch?: number;
    rate?: number;
}

export interface ITremolo {
    frequency?: number;
    depth?: number;
}

export interface IVibrato {
    frequency?: number;
    depth?: number;
}

export interface IRotation {
    rotationHz?: number;
}

export interface IEcho {
    delay?: number;
    feedback?: number;
    mix?: number;
}

export interface IChorus {
    rate?: number;
    depth?: number;
    delay?: number;
    mix?: number;
    feedback?: number;
}

export interface ICompressor {
    threshold?: number;
    ratio?: number;
    attack?: number;
    release?: number;
    gain?: number;
}

export interface IHighPass {
    smoothing?: number;
}

export interface IPhaser {
    stages?: number;
    rate?: number;
    depth?: number;
    feedback?: number;
    mix?: number;
    minFrequency?: number;
    maxFrequency?: number;
}

export interface ISpatial {
    depth?: number;
    rate?: number;
}

export interface IDistortion {
    sinOffset?: number;
    sinScale?: number;
    cosOffset?: number;
    cosScale?: number;
    tanOffset?: number;
    tanScale?: number;
    offset?: number;
    scale?: number;
}

export interface IChannelMix {
    leftToLeft?: number;
    leftToRight?: number;
    rightToLeft?: number;
    rightToRight?: number;
}

export interface ILowPass {
    smoothing?: number;
}

export interface IFilters {
    volume?: number;
    equalizer?: IEqualizerBand[];
    karaoke?: IKaraoke;
    timescale?: ITimescale;
    tremolo?: ITremolo;
    vibrato?: IVibrato;
    rotation?: IRotation;
    distortion?: IDistortion;
    channelMix?: IChannelMix;
    lowPass?: ILowPass;
    echo?: IEcho;
    chorus?: IChorus;
    compressor?: ICompressor;
    highpass?: IHighPass;
    phaser?: IPhaser;
    spatial?: ISpatial;
    pluginFilters?: Record<string, any>;
}

export type FadingCurve = "linear" | "exponential" | "logarithmic" | "s-curve";

export interface IFadingSection {
    duration?: number;
    curve?: FadingCurve;
}

export interface IFadingOptions {
    enabled?: boolean;
    trackStart?: IFadingSection;
    trackEnd?: IFadingSection;
    trackStop?: IFadingSection;
    seek?: IFadingSection;
    ducking?: IFadingSection;
}

export interface ILyricsLine {
    text: string;
    time: number | null;
    duration: number | null;
    words?: Array<Record<string, unknown>>;
    kind?: 'lyric' | 'instrumental';
    section?: string;
    agent?: string;
    isBackground?: boolean;
    alternatives?: Array<{
        kind: 'translation' | 'romanization';
        text: string;
        language?: string;
    }>;
}

export interface ILyricsData {
    synced: boolean;
    lang?: string;
    source?: string;
    lines: ILyricsLine[];
    name?: string;
    provider?: string;
    kind?: 'lyrics' | 'captions';
    introEndMs?: number;
    outroStartMs?: number;
    timing?: {
        granularity: 'none' | 'line' | 'token';
        totalLines: number;
        timedLines: number;
        tokenTimedLines: number;
    };
    attribution?: {
        name: string;
        url: string;
        submitter?: {
            name: string;
            url: string;
        };
    };
}

export interface ILyricsResponse {
    loadType: "lyrics" | "empty";
    data: ILyricsData | Record<string, any>;
}

export interface IMeaningResponse {
    loadType: string;
    data: Record<string, any>;
}

export interface IChapterThumbnail {
    url: string;
    width: number;
    height: number;
}

export interface IChapter {
    title: string;
    startTime: number;
    endTime?: number;
    duration?: number;
    thumbnails?: IChapterThumbnail[];
}

export type RoutePlannerType = "RotatingIpRoutePlanner" | "NanoIpRoutePlanner" | "RotatingNanoIpRoutePlanner" | "BalancingIpRoutePlanner";
export type IpBlockType = "Inet4Address" | "Inet6Address";

export interface IFailingAddress {
    failingAddress: string;
    failingTimestamp: number;
    failingTime: string;
}

export interface IIpBlock {
    type: IpBlockType;
    size: string;
}

export interface IRoutePlannerDetails {
    ipBlock: IIpBlock;
    failingAddresses: IFailingAddress[];
    rotateIndex?: string;
    ipIndex?: string;
    currentAddress?: string;
    currentAddressIndex?: string;
    blockIndex?: string;
}

export interface IRoutePlannerStatus {
    class?: RoutePlannerType;
    details?: IRoutePlannerDetails;
}
