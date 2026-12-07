# Destination and attraction search

The homepage searches the five region directories in `index.html`, supplements the countries used by featured content, and adds the curated landmarks in `attractions.json`. This is a maintained editorial catalogue, not a live inventory of every attraction worldwide. Availability and booking details come from GetYourGuide after following an experience link.

Run `node scripts/build-search.mjs` then `node --test tests/search.test.cjs`. Netlify runs both commands before publishing the repository root from `homepage-v2`.

Search accepts city, country, landmark and activity words. It normalizes accents and punctuation, includes named aliases and tolerates a single edit in words of five or more characters. The travel style selector intersects the text results. Only destinations with relevant descriptive text or a curated attraction receive activity categories; unclassified destinations remain searchable with All Travel Styles.

Attraction URLs are permanent static pages: `/attractions/{country}/{attraction}/`. Each includes canonical and Open Graph metadata in its initial HTML for Facebook crawlers. Keep existing slugs stable when updating titles. These are attraction-specific GetYourGuide searches rather than promises of a particular ticket product.

Facebook automation sources:

Both autocomplete suggestions and submitted search results open GetYourGuide experiences directly, using the attraction or destination name and location. Destination searches also carry the selected activity style. Permanent attraction pages remain available separately for Facebook automation links.

- `https://tiptoetheworld.com/attraction-links.csv`
- `https://tiptoetheworld.com/attraction-links.json`

Each row provides the name, country, city, categories and absolute attraction URL. The generated pages and search index are committed so the repository also works as a static site. The build refreshes them from the source catalogue. New attraction pages are included in `sitemap.xml`.

## Researched popular experiences

`popular-activities.json` records an editorial selection researched from GetYourGuide destination listings, with a source listing, destination selection source, review date, original description, planning note, aliases and direct product URL. The initial collection contains 41 selections across ten destinations; existing matching attractions are enriched rather than duplicated. The build produces `/popular-experiences/`, individual attraction guides and `/popular-experience-links.csv`, and adds the collection to the homepage and sitemap.

Search results for these selections open the specific GetYourGuide product directly with partner attribution. Guide pages remain separately available for sharing and editorial discovery. The collection does not claim to be a worldwide sales ranking. Prices, ratings, customer reviews and supplier photographs are not copied into this dataset. Recheck the source listing before changing a product or its original guide.

Wellness & Spas and Family Activities are included in the shared travel-style controls. The publishing build generates and checks the complete output, including shared search on secondary pages.

## Featured destinations

The featured-destinations.json catalogue preserves the original six Editor's Picks and adds six destinations. scripts/build-featured.mjs generates /featured-destinations/ with region and travel-style filters and accessible expandable mini-guides, updates the matching homepage panel and sitemap, and runs before shared search is installed. Featured cards use the same responsive four/three/two/one-column grid and centered action area as Popular Experiences. New card photos reference exact existing GetYourGuide activity images with subject captions and source links. Existing featured photos are retained.
