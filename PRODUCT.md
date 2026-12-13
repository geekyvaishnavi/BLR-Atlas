# BLR Atlas — Product Requirements Document

## 1. Product Overview

**Product Name:** BLR Atlas  
**Tagline:** Discover Bengaluru, one place at a time.

BLR Atlas is a map-first city discovery platform that helps people explore Bengaluru and discover interesting places through interactive maps, categories, search and powerful filters.

The platform brings cafes, restaurants, parks, bookstores, libraries, tourist attractions and other points of interest into one searchable interface.

The goal is to make discovering Bengaluru easier, faster and more intuitive.

## 2. Problem Statement

Discovering good places in a large city like Bengaluru can be overwhelming.

People often struggle to:
- Find places based on their interests.
- Discover lesser-known places.
- Compare nearby options.
- Find places within a specific budget.
- Explore neighbourhoods without knowing their names.
- Find suitable places for specific activities.

Existing platforms often focus on individual businesses or generic location search.

BLR Atlas aims to provide a unified, map-first discovery experience.

## 3. Target Audience

Primary users:

- Students exploring Bengaluru.
- Working professionals.
- People new to Bengaluru.
- Tourists and visitors.
- People looking for cafes and work-friendly spaces.
- People interested in discovering neighbourhoods.

## 4. Product Goals

1. Make Bengaluru easy to explore.
2. Provide a centralised discovery interface.
3. Enable category-based and attribute-based filtering.
4. Make geographical exploration intuitive.
5. Use publicly available and appropriately licensed datasets.
6. Maintain transparency about data sources and freshness.

## 5. Core Features

### 5.1 Interactive Map

The map is the primary interface.

Requirements:
- Display Bengaluru.
- Show locations as map markers.
- Support zooming and panning.
- Cluster markers when zoomed out.
- Update visible results based on map boundaries.
- Open place details when a marker is selected.
- Support different map layers.

Technology: MapLibre GL JS.

### 5.2 Place Categories

Initial categories:

- Cafes
- Restaurants
- Parks
- Bookstores
- Libraries
- Tourist attractions
- Shopping
- Museums
- Entertainment
- Sports and activities
- Coworking spaces
- Bakeries and desserts
- Bars and pubs
- Hotels and stays
- Lakes

Users should be able to select multiple categories.

### 5.3 Search

Users should be able to search by:

- Place name.
- Locality.
- Category.
- Neighbourhood.

Search should support partial matches and useful suggestions.

### 5.4 Filters

Initial filters:

**General**
- Category
- Locality
- Distance

**Cafe-specific**
- Outdoor seating
- Takeaway
- Wi-Fi (only when verified or sourced)
- Wheelchair accessibility

**Restaurant-specific**
- Cuisine
- Vegetarian options
- Outdoor seating
- Price range

**Parks**
- Walking paths
- Playgrounds
- Sports facilities
- Accessibility

Only display filters supported by available data.

### 5.5 Place Details

When a user selects a location, show:

- Place name.
- Category.
- Address.
- Coordinates.
- Available photographs.
- Available amenities.
- Opening hours, when sourced.
- Website and contact details, when available.
- Data source.
- Last updated date.
- External navigation link.

Never invent missing information.

### 5.6 Neighbourhood Exploration

Users should be able to explore Bengaluru by locality.

Initial areas:
- Indiranagar
- Koramangala
- HSR Layout
- Whitefield
- Jayanagar
- JP Nagar
- BTM Layout
- MG Road
- Malleshwaram
- Banashankari

Show nearby places and category distributions for each area.

## 6. Data Strategy

Public data is the foundation of BLR Atlas.

### Primary sources

**OpenStreetMap**
- Cafes.
- Restaurants.
- Parks.
- Buildings.
- Roads.
- Localities.
- Other points of interest.

API: Overpass API.

**OpenCity**
- Bengaluru public datasets.
- Administrative boundaries.
- Public infrastructure.

**Wikidata**
- Cultural attractions.
- Museums.
- Landmarks.
- Historical locations.

**Wikimedia Commons**
- Appropriately licensed photographs.

### Data principles

- Respect source licensing.
- Preserve original source identifiers.
- Store attribution information.
- Track data import timestamps.
- Deduplicate locations.
- Validate coordinates.
- Don't fabricate missing attributes.
- Clearly distinguish sourced and community-submitted information.

## 7. Technology Stack

### Frontend
- Next.js
- React
- TypeScript
- Tailwind CSS
- MapLibre GL JS

### Backend
- Python
- FastAPI

### Database
- PostgreSQL
- PostGIS

### Data ingestion
- Python scripts
- Overpass API
- GeoJSON
- CSV
- Public government datasets

### Deployment
- Vercel for frontend.
- Render or equivalent for backend.
- Managed PostgreSQL with PostGIS support.

## 8. Initial Database Design

### places

- id
- source
- source_id
- name
- category
- subcategory
- description
- address
- locality
- latitude
- longitude
- location_geometry
- website
- phone
- opening_hours
- source_url
- last_updated
- created_at

### place_amenities

- id
- place_id
- amenity
- value
- source
- verified

### place_images

- id
- place_id
- image_url
- attribution
- licence
- source

### localities

- id
- name
- slug
- boundary_geometry
- source

### data_imports

- id
- source
- imported_at
- records_processed
- records_added
- records_updated
- status

Use appropriate unique constraints to prevent duplicate imports.

## 9. UI/UX Direction

The product should feel like a modern city exploration tool.

### Design principles

- Map-first interface.
- Minimal and clean layout.
- Strong search experience.
- Easy-to-use filters.
- Clear typography.
- Subtle animations.
- Responsive design.
- Fast loading.
- No unnecessary visual clutter.

### Main layout

**Desktop**
- Navigation/header.
- Search bar.
- Category selector.
- Filters sidebar.
- Interactive map.
- Place detail panel.

**Mobile**
- Full-screen map.
- Floating search.
- Horizontal category filters.
- Bottom-sheet place cards.
- Easy access to filters.

## 10. MVP Scope

The first version should include:

1. Bengaluru interactive map.
2. OpenStreetMap data ingestion.
3. Place categories.
4. Search.
5. Locality filters.
6. Map markers and clustering.
7. Place details.
8. Source attribution.
9. Responsive interface.

Do not build initially:

- Booking system.
- User authentication.
- Payments.
- AI recommendations.
- Complex review systems.
- Social networking.
- Business owner dashboards.

## 11. Future Features

After validating the MVP:

- User-created collections.
- Community-submitted places.
- Verified reviews.
- Favourite locations.
- Shareable maps.
- Custom itineraries.
- Commute-based discovery.
- Price and budget filters.
- Trending neighbourhoods.
- Personalised recommendations.

## 12. Success Metrics

Initial metrics:

- Number of unique places indexed.
- Percentage of places with valid coordinates.
- Search success rate.
- Number of map interactions.
- Number of places viewed.
- Returning users.
- Data freshness.
- Duplicate record rate.

## 13. Development Guidelines for AI Coding Agents

When implementing this product:

1. Read PRODUCT.md before making architectural decisions.
2. Build features incrementally.
3. Follow a modular architecture.
4. Use reusable components.
5. Maintain strict TypeScript types.
6. Keep data ingestion separate from API logic.
7. Keep backend and frontend concerns separate.
8. Write tests for important functionality.
9. Never use invented data as actual public data.
10. Preserve data source attribution.
11. Avoid unnecessary dependencies.
12. Do not implement future features unless requested.

## 14. Product Vision

BLR Atlas should become a useful digital map for discovering Bengaluru.

It should help people answer one simple question:

**"Where should I go in Bengaluru?"**