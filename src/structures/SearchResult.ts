import { readLavaSrcPlaylistMetadata, type LavaSrcPlaylistMetadata } from '../backends/LavaSrcMetadata';
import type { IRESTLoadTracks, ITrack } from "../typings/Interfaces";
import { LoadType, type TPartialTrackProperties } from "../typings/types";
import { Track } from "../entities/Track";

/** Preserve the extended collection info without changing the legacy duration or inventing totals. */
function readPlaylistMetadata(value: unknown): SearchResult['playlistMetadata'] {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const info = value as Record<string, unknown>;
    const result: NonNullable<SearchResult['playlistMetadata']> = {};
    for (const key of ['identifier', 'uri', 'artworkUrl', 'author', 'authorUrl', 'sourceName'] as const) {
        const field = info[key];
        if (field === null || typeof field === 'string' && field.trim().length > 0 && field.length <= 16384) result[key] = field;
    }
    for (const key of ['totalTracks', 'totalDuration'] as const) {
        const field = info[key];
        if (field === null || typeof field === 'number' && Number.isSafeInteger(field) && field >= 0) result[key] = field;
    }
    for (const key of ['loadedTracks', 'loadedDuration'] as const) {
        const field = info[key];
        if (typeof field === 'number' && Number.isSafeInteger(field) && field >= 0) result[key] = field;
    }
    for (const key of ['isPartial', 'isAlbum', 'isExplicit'] as const) {
        const field = info[key];
        if (field === null || typeof field === 'boolean') result[key] = field;
    }
    for (const key of ['createdAt', 'updatedAt'] as const) {
        const field = info[key];
        if (field === null || typeof field === 'string' && field.length <= 64 &&
            /^\d{4}-\d{2}-\d{2}T/.test(field) && Number.isFinite(Date.parse(field))) result[key] = field;
    }
    return Object.keys(result).length > 0 ? result : undefined;
}

export class SearchResult {
    public loadType: LoadType;
    public tracks: Track[];
    /** Original collection metadata, detached from the wire response. */
    public playlistPluginInfo?: Record<string, unknown>;
    public playlistInfo?: { name: string; selectedTrack: number; duration: number };
    /** Optional upstream collection metadata; counts describe the server response before SDK limits. */
    public playlistMetadata?: {
        identifier?: string | null;
        uri?: string | null;
        artworkUrl?: string | null;
        author?: string | null;
        authorUrl?: string | null;
        sourceName?: string | null;
        totalTracks?: number | null;
        loadedTracks?: number;
        totalDuration?: number | null;
        loadedDuration?: number;
        isPartial?: boolean | null;
        isAlbum?: boolean | null;
        isExplicit?: boolean | null;
        createdAt?: string | null;
        updatedAt?: string | null;
    };
    public exception?: {
        message: string;
        severity: string;
    };

    constructor(response: IRESTLoadTracks, requester?: any, playlistLoadLimit?: number, partialTrackOptions?: readonly TPartialTrackProperties[]) {
        switch (response.loadType) {
            case "track":
                this.loadType = LoadType.TRACK;
                this.tracks = [new Track(response.data, requester, undefined, partialTrackOptions)];
                break;

            case "playlist":
                this.loadType = LoadType.PLAYLIST;
                const plugin = response.data.pluginInfo;
                if (plugin && typeof plugin === 'object' && !Array.isArray(plugin)) {
                    this.playlistPluginInfo = structuredClone(plugin);
                }
                this.tracks = response.data.tracks
                    .slice(0, playlistLoadLimit)
                    .map((track: ITrack) => new Track(track, requester, undefined, partialTrackOptions));
                this.playlistMetadata = readPlaylistMetadata(response.data.info);
                this.playlistInfo = {
                    duration: response.data.tracks.reduce(
                        (acc: number, cur: ITrack) => acc + (cur.info.length || 0),
                        0
                    ),
                    name: response.data.info.name,
                    selectedTrack: response.data.info.selectedTrack
                };
                break;

            case "search":
                this.loadType = LoadType.SEARCH;
                this.tracks = response.data.map((track: ITrack) => new Track(track, requester, undefined, partialTrackOptions));
                break;

            case "empty":
                this.loadType = LoadType.EMPTY;
                this.tracks = [];
                break;

            case "error":
                this.loadType = LoadType.ERROR;
                this.tracks = [];
                this.exception = response.data;
                break;
            
            default:
                this.loadType = LoadType.EMPTY;
                this.tracks = [];
                break;
        }
    }

    public getLavaSrcMetadata(): LavaSrcPlaylistMetadata | undefined {
        return readLavaSrcPlaylistMetadata(this.playlistPluginInfo);
    }

    public get isPlaylist(): boolean {
        return this.loadType === LoadType.PLAYLIST;
    }

    public get isTrack(): boolean {
        return this.loadType === LoadType.TRACK;
    }

    public get isSearch(): boolean {
        return this.loadType === LoadType.SEARCH;
    }

    public get isEmpty(): boolean {
        return this.loadType === LoadType.EMPTY;
    }

    public get isError(): boolean {
        return this.loadType === LoadType.ERROR;
    }
}
