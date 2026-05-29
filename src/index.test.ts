import { describe, expect, it } from "vitest";
import {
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
} from "./index";

const config = {
  apiUrl: "https://collectionapi.metmuseum.org/public/collection/v1",
  query: "sunflowers",
  limit: 10,
  hasImages: true,
};

const object = {
  objectID: 436524,
  isHighlight: false,
  accessionNumber: "49.30",
  accessionYear: "1949",
  isPublicDomain: true,
  primaryImage: "https://images.metmuseum.org/CRDImages/ep/original/DT1567.jpg",
  primaryImageSmall: "https://images.metmuseum.org/CRDImages/ep/web-large/DT1567.jpg",
  objectName: "Painting",
  title: "Sunflowers",
  artistDisplayName: "Vincent van Gogh",
  artistNationality: "Dutch",
  objectDate: "1887",
  objectBeginDate: 1887,
  objectEndDate: 1887,
  medium: "Oil on canvas",
  dimensions: "17 x 24 in.",
  culture: "Dutch",
  classification: "Paintings",
  department: "European Paintings",
  objectURL: "https://www.metmuseum.org/art/collection/search/436524",
  tags: [{ term: "Flowers" }, { term: "Still Life" }],
};

describe("Met Museum object helpers", () => {
  it("builds ids", () => {
    expect(objectSubjectId(436524)).toBe("metmuseum.object:436524");
    expect(parseObjectSubjectId("metmuseum.object:436524")).toBe("436524");
    expect(() => parseObjectSubjectId("metmuseum.object:not-valid")).toThrow(/expected id/);
  });

  it("maps records to subjects", () => {
    const subject = subjectFromRecord(config, object, "2026-05-29T20:00:00Z");
    expect(subject.id).toBe("metmuseum.object:436524");
    expect(subject.kind).toBe("metmuseum.object");
    expect(subject.title).toBe("Sunflowers");
    expect(subject.status).toBe("done");
    expect(subject.native_status).toBe("public-domain");
    expect(subject.assignee).toBe("Vincent van Gogh");
    expect(subject.priority).toBe(3);
    expect(subject.url).toBe("https://www.metmuseum.org/art/collection/search/436524");
    expect(subject.custom?.object_id).toBe(436524);
  });

  it("extracts object fields", () => {
    expect(objectId(object)).toBe("436524");
    expect(titleFromRecord(object)).toBe("Sunflowers");
    expect(imageUrlFromRecord(object)).toBe("https://images.metmuseum.org/CRDImages/ep/web-large/DT1567.jpg");
    expect(descriptionFromRecord(object)).toBe("Vincent van Gogh | 1887 | Oil on canvas | Dutch");
    expect(nativeStatus({ ...object, isHighlight: true })).toBe("highlight");
    expect(statusFromRecord({})).toBe("ready");
    expect(priorityFromRecord({ ...object, primaryImage: undefined, primaryImageSmall: undefined, additionalImages: [] })).toBe(4);
  });

  it("labels and filters records", () => {
    expect(labelsFromRecord(object)).toEqual(["metmuseum", "met-museum", "object", "public-domain", "department:european-paintings", "artist:vincent-van-gogh", "culture:dutch", "classification:paintings", "image"]);
    expect(matchesConfiguredFilters({ ...config, localQuery: "van gogh" }, object)).toBe(true);
    expect(matchesConfiguredFilters({ ...config, localQuery: "does-not-match" }, object)).toBe(false);
    expect(matchesFilters(config, object, { labels_all: ["metmuseum", "image"] })).toBe(true);
  });

  it("normalizes API responses", () => {
    expect(idsFromSearchResponse({ total: 70, objectIDs: [436524, 484935, 437112] }, 2)).toEqual([436524, 484935]);
    expect(idsFromSearchResponse({ total: 0, objectIDs: null }, 10)).toEqual([]);
  });
});
