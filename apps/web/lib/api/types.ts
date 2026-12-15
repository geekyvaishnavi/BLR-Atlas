/**
 * Short names for the API's response types. `schema.d.ts` is generated from
 * `openapi.json` (`npm run gen:api`); never edit either by hand.
 */
import type { components } from "./schema";

type Schemas = components["schemas"];

export type PlaceFeatureCollection = Schemas["PlaceFeatureCollection"];
export type PlaceFeature = Schemas["PlaceFeature"];
export type PlaceDetail = Schemas["PlaceDetail"];
export type Amenity = Schemas["Amenity"];
export type Image = Schemas["Image"];
export type HoursInterval = Schemas["HoursInterval"];
export type Summary = Schemas["Summary"];
export type TreeFeatureCollection = Schemas["TreeFeatureCollection"];
export type SearchResults = Schemas["SearchResults"];
export type PlaceSuggestion = Schemas["PlaceSuggestion"];
export type LocalitySuggestion = Schemas["LocalitySuggestion"];
export type CategorySuggestion = Schemas["CategorySuggestion"];
export type LocalitySummary = Schemas["LocalitySummary"];
export type LocalityDetail = Schemas["LocalityDetail"];
export type AvailableFilters = Schemas["AvailableFilters"];
export type FilterOption = Schemas["FilterOption"];
export type SourceInfo = Schemas["SourceInfo"];
