import { definePlugin, PluginKind, type Subject, type SubjectBackend, type SubjectListParams, type SubjectStatus } from "@launchapp-dev/animus-plugin-sdk";

const NAME = "animus-subject-metmuseum-objects";
const VERSION = "0.1.0";
const SUBJECT_KIND = "metmuseum.object";
const DEFAULT_API_URL = "https://collectionapi.metmuseum.org/public/collection/v1";
const DEFAULT_QUERY = "sunflowers";

interface Config {
  apiUrl: string;
  query: string;
  localQuery?: string;
  limit: number;
  hasImages: boolean;
  departmentId?: string;
}

interface MetSearchResponse {
  total?: number;
  objectIDs?: number[] | null;
}

interface MetObject {
  objectID?: number;
  isHighlight?: boolean;
  accessionNumber?: string;
  accessionYear?: string;
  isPublicDomain?: boolean;
  primaryImage?: string;
  primaryImageSmall?: string;
  additionalImages?: string[];
  objectName?: string;
  title?: string;
  culture?: string;
  period?: string;
  dynasty?: string;
  reign?: string;
  portfolio?: string;
  artistRole?: string;
  artistPrefix?: string;
  artistDisplayName?: string;
  artistDisplayBio?: string;
  artistSuffix?: string;
  artistAlphaSort?: string;
  artistNationality?: string;
  artistBeginDate?: string;
  artistEndDate?: string;
  objectDate?: string;
  objectBeginDate?: number;
  objectEndDate?: number;
  medium?: string;
  dimensions?: string;
  creditLine?: string;
  geographyType?: string;
  city?: string;
  state?: string;
  county?: string;
  country?: string;
  region?: string;
  subregion?: string;
  locale?: string;
  locus?: string;
  excavation?: string;
  river?: string;
  classification?: string;
  rightsAndReproduction?: string;
  linkResource?: string;
  metadataDate?: string;
  repository?: string;
  objectURL?: string;
  tags?: Array<{ term?: string; AAT_URL?: string; Wikidata_URL?: string }>;
  department?: string;
}

function optionalEnv(name: string): string | undefined {
  const raw = process.env[name]?.trim();
  return raw === "" ? undefined : raw;
}

function normalizeBaseUrl(raw: string | undefined, fallback: string): string {
  return (raw ?? fallback).replace(/\/+$/, "");
}

function readPositiveInt(raw: string | undefined, fallback: number, max: number): number {
  if (!raw) return fallback;
  const value = Number.parseInt(raw, 10);
  if (!Number.isFinite(value) || value < 1) return fallback;
  return Math.min(value, max);
}

function readBoolean(raw: string | undefined, fallback: boolean): boolean {
  if (!raw) return fallback;
  return ["1", "true", "yes", "on"].includes(raw.toLowerCase());
}

function readConfig(): Config {
  return {
    apiUrl: normalizeBaseUrl(optionalEnv("METMUSEUM_API_URL"), DEFAULT_API_URL),
    query: optionalEnv("METMUSEUM_QUERY") ?? DEFAULT_QUERY,
    localQuery: optionalEnv("METMUSEUM_LOCAL_QUERY"),
    limit: readPositiveInt(optionalEnv("METMUSEUM_LIMIT"), 10, 50),
    hasImages: readBoolean(optionalEnv("METMUSEUM_HAS_IMAGES"), true),
    departmentId: optionalEnv("METMUSEUM_DEPARTMENT_ID"),
  };
}

function encodePart(value: string): string {
  return encodeURIComponent(value);
}

function decodePart(value: string): string {
  return decodeURIComponent(value);
}

function normalizeLabelValue(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "unknown";
}

function objectId(record: MetObject): string {
  return record.objectID === undefined ? "" : String(record.objectID);
}

function objectSubjectId(id: string | number): string {
  return `${SUBJECT_KIND}:${encodePart(String(id))}`;
}

function parseObjectSubjectId(id: string): string {
  const raw = id.startsWith(`${SUBJECT_KIND}:`) ? id.slice(`${SUBJECT_KIND}:`.length) : id;
  const value = decodePart(raw).trim();
  if (!/^\d+$/.test(value)) throw new Error(`expected id '${SUBJECT_KIND}:<object-id>', got '${id}'`);
  return value;
}

function titleFromRecord(record: MetObject): string {
  return record.title || record.objectName || objectId(record);
}

function imageUrlFromRecord(record: MetObject): string | undefined {
  return record.primaryImageSmall || record.primaryImage || record.additionalImages?.[0];
}

function nativeStatus(record: MetObject): string {
  if (record.isHighlight) return "highlight";
  if (record.isPublicDomain) return "public-domain";
  return "object";
}

function statusFromRecord(record: MetObject): SubjectStatus {
  return record.objectID && titleFromRecord(record) ? "done" : "ready";
}

function priorityFromRecord(record: MetObject): number {
  if (record.isHighlight) return 2;
  if (imageUrlFromRecord(record)) return 3;
  return 4;
}

function labelsFromRecord(record: MetObject): string[] {
  const labels = new Set<string>(["metmuseum", "met-museum", "object", nativeStatus(record)]);
  if (record.department) labels.add(`department:${normalizeLabelValue(record.department)}`);
  if (record.artistDisplayName) labels.add(`artist:${normalizeLabelValue(record.artistDisplayName)}`);
  if (record.culture) labels.add(`culture:${normalizeLabelValue(record.culture)}`);
  if (record.classification) labels.add(`classification:${normalizeLabelValue(record.classification)}`);
  if (record.isPublicDomain) labels.add("public-domain");
  if (imageUrlFromRecord(record)) labels.add("image");
  return [...labels];
}

function descriptionFromRecord(record: MetObject): string {
  return [record.artistDisplayName, record.objectDate, record.medium, record.culture].filter(Boolean).join(" | ");
}

function subjectFromRecord(_config: Config, record: MetObject, fetchedAt = new Date().toISOString()): Subject {
  return {
    id: objectSubjectId(objectId(record)),
    kind: SUBJECT_KIND,
    title: titleFromRecord(record),
    description: descriptionFromRecord(record),
    status: statusFromRecord(record),
    created_at: fetchedAt,
    updated_at: record.metadataDate || fetchedAt,
    labels: labelsFromRecord(record),
    assignee: record.artistDisplayName || record.department,
    url: record.objectURL,
    native_status: nativeStatus(record),
    priority: priorityFromRecord(record),
    custom: {
      object_id: record.objectID,
      accession_number: record.accessionNumber,
      accession_year: record.accessionYear,
      is_highlight: record.isHighlight,
      is_public_domain: record.isPublicDomain,
      department: record.department,
      object_name: record.objectName,
      artist: record.artistDisplayName,
      artist_nationality: record.artistNationality,
      object_date: record.objectDate,
      object_begin_date: record.objectBeginDate,
      object_end_date: record.objectEndDate,
      medium: record.medium,
      dimensions: record.dimensions,
      culture: record.culture,
      classification: record.classification,
      geography: [record.city, record.state, record.country, record.region].filter(Boolean).join(", "),
      image_url: imageUrlFromRecord(record),
      tags: record.tags?.map((tag) => tag.term).filter(Boolean),
      raw: record,
    },
  };
}

function idsFromSearchResponse(response: MetSearchResponse, limit: number): number[] {
  return (response.objectIDs ?? []).slice(0, limit);
}

function matchesConfiguredFilters(config: Config, record: MetObject): boolean {
  if (!config.localQuery) return true;
  const needle = config.localQuery.toLowerCase();
  const haystack = [
    objectId(record),
    titleFromRecord(record),
    record.objectName,
    record.department,
    record.artistDisplayName,
    record.artistDisplayBio,
    record.artistNationality,
    record.objectDate,
    record.medium,
    record.dimensions,
    record.culture,
    record.classification,
    record.country,
    record.region,
    record.tags?.map((tag) => tag.term).join(" "),
  ].join(" ").toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(config: Config, record: MetObject, params: SubjectListParams): boolean {
  if (!objectId(record) || !matchesConfiguredFilters(config, record)) return false;
  const subject = subjectFromRecord(config, record);
  if (params.status && params.status.length > 0 && !params.status.includes(subject.status)) return false;
  if (params.assignee && params.assignee.length > 0 && (!subject.assignee || !params.assignee.includes(subject.assignee))) return false;
  const labels = new Set(subject.labels ?? []);
  if (params.labels_all && !params.labels_all.every((label) => labels.has(label))) return false;
  if (params.labels_any && params.labels_any.length > 0 && !params.labels_any.some((label) => labels.has(label))) return false;
  if (params.updated_since && new Date(subject.updated_at) < new Date(params.updated_since)) return false;
  return true;
}

class MetMuseumObjectsClient {
  constructor(private readonly config: Config) {}

  async requestJson<T>(path: string, configure?: (url: URL) => void): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    configure?.(url);
    const response = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": `${NAME}/${VERSION} (https://github.com/launchapp-dev/${NAME}; mailto:opensource@launchapp.dev)`,
      },
    });
    const text = await response.text();
    if (!response.ok) throw new Error(`Met Museum API ${response.status} ${response.statusText}: ${text.slice(0, 500)}`);
    return JSON.parse(text) as T;
  }

  async searchIds(): Promise<number[]> {
    const response = await this.requestJson<MetSearchResponse>("/search", (url) => {
      url.searchParams.set("q", this.config.query);
      if (this.config.hasImages) url.searchParams.set("hasImages", "true");
      if (this.config.departmentId) url.searchParams.set("departmentId", this.config.departmentId);
    });
    return idsFromSearchResponse(response, this.config.limit);
  }

  async get(id: string | number): Promise<MetObject> {
    return this.requestJson<MetObject>(`/objects/${encodePart(String(id))}`);
  }

  async list(): Promise<MetObject[]> {
    const ids = await this.searchIds();
    return Promise.all(ids.map((id) => this.get(id)));
  }
}

function buildBackend(): SubjectBackend {
  let cached: { client: MetMuseumObjectsClient; config: Config } | null = null;
  const runtime = (): { client: MetMuseumObjectsClient; config: Config } => {
    if (!cached) {
      const config = readConfig();
      cached = { client: new MetMuseumObjectsClient(config), config };
    }
    return cached;
  };
  return {
    async list(params) {
      const { client, config } = runtime();
      const records = await client.list();
      return {
        subjects: records.filter((record) => matchesFilters(config, record, params)).map((record) => subjectFromRecord(config, record)),
        next_cursor: null,
        fetched_at: new Date().toISOString(),
      };
    },
    async get(params) {
      const { client, config } = runtime();
      return subjectFromRecord(config, await client.get(parseObjectSubjectId(params.id)));
    },
    schema() {
      return {
        kinds: [SUBJECT_KIND],
        status_values: ["ready", "in-progress", "blocked", "done", "cancelled"],
        supports_watch: false,
        supports_create: false,
        supports_pagination: false,
        native_status_values: ["object", "public-domain", "highlight"],
        status_dispatch_hints: [{ native_status: "highlight", status: "done" }],
        custom_fields: ["object_id", "accession_number", "accession_year", "is_highlight", "is_public_domain", "department", "object_name", "artist", "artist_nationality", "object_date", "object_begin_date", "object_end_date", "medium", "dimensions", "culture", "classification", "geography", "image_url", "tags", "raw"],
      };
    },
    async health() {
      try {
        const { client } = runtime();
        await client.searchIds();
        return { status: "healthy", uptime_ms: null, memory_usage_bytes: null, last_error: null };
      } catch (err) {
        return { status: "unhealthy", uptime_ms: null, memory_usage_bytes: null, last_error: String(err) };
      }
    },
  };
}

export {
  MetMuseumObjectsClient,
  descriptionFromRecord,
  idsFromSearchResponse,
  imageUrlFromRecord,
  labelsFromRecord,
  matchesConfiguredFilters,
  matchesFilters,
  nativeStatus,
  objectId,
  objectSubjectId,
  parseObjectSubjectId,
  priorityFromRecord,
  statusFromRecord,
  subjectFromRecord,
  titleFromRecord,
};

const plugin = definePlugin({
  kind: PluginKind.SubjectBackend,
  name: NAME,
  version: VERSION,
  description: "Metropolitan Museum of Art collection object subject backend plugin for Animus",
  subject_kinds: [SUBJECT_KIND],
  env_required: [
    { name: "METMUSEUM_QUERY", description: `Optional Met Museum object search query. Defaults to ${DEFAULT_QUERY}.`, required: false },
    { name: "METMUSEUM_API_URL", description: `Optional Met Museum API base URL. Defaults to ${DEFAULT_API_URL}.`, required: false },
    { name: "METMUSEUM_LOCAL_QUERY", description: "Optional local text query applied to objects after fetch.", required: false },
    { name: "METMUSEUM_LIMIT", description: "Optional maximum object count from 1 to 50. Defaults to 10.", required: false },
    { name: "METMUSEUM_HAS_IMAGES", description: "Optional boolean for requiring images in search results. Defaults to true.", required: false },
    { name: "METMUSEUM_DEPARTMENT_ID", description: "Optional Met Museum department ID filter.", required: false },
  ],
  impl: buildBackend(),
});

function isDirectRun(): boolean {
  const entry = process.argv[1] ?? "";
  return entry.endsWith("index.cjs") || entry.endsWith("index.js") || entry.endsWith(NAME);
}

if (isDirectRun()) {
  plugin.run().catch((err) => {
    process.stderr.write(`[${NAME}] fatal: ${String(err)}\n`);
    process.exit(1);
  });
}
