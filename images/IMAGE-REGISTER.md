# Tiptoe the World — Master Image Register

Maintain one record per image, including existing and replacement images across all continents. Preserve original filenames. Never infer photographer, licence or source URL without evidence; mark unknown fields unverified. Retain replacement history.

## Register fields
Continent, country, region, destination, original filename, repository path, source provider, original image page URL, photographer, photographer profile URL, provider image ID, licence and restrictions, licence verification date, dimensions, aspect ratio, file size, date added, website placements, alt text, display verification, replacement history.

## Initial status
Existing destination mappings require reconciliation with this register. Australia uploads are awaiting reconciliation. Individual source and licensing details have not yet been verified.

## Records
No individual provenance records verified yet.

## Popular experience destination photographs — 7 December 2026

The ten destination photographs in `../popular-images.json` have source-page location, photographer and free Unsplash licence evidence checked, and were visually inspected in the browser. All ten loaded successfully at a requested width of 640 pixels. The register preserves the provider asset IDs, original photo-page URLs, photographers, licence URL, alt text, destination captions and verification date. Photographer profile URLs are not separately recorded; attribution links point to each original photograph page.

These images illustrate destinations rather than every individual activity. They are used on 41 collection cards and their individual guides with explicit destination captions and visible credits. They are remotely served through the Unsplash image CDN with responsive resizing and display cropping. Existing candidate photographs and their review status are unchanged.

## Activity image correction — 2026-12-07
The previous ten destination-context images were removed from all 41 popular experience cards and guides. Each replacement is the first supplier gallery image provided on its exact GetYourGuide activity listing, keyed by product ID in popular-images.json. Source listing URLs and the partner image guidelines are recorded there. Use only to promote the matching GetYourGuide activity; no destination-image fallback. Guide images are inline after the introduction, booking link and affiliate disclosure, not supplier hero banners. No independent photographer or open licence is claimed.

## Featured destinations — 2026-12-07
The six added destinations reuse the exact GetYourGuide activity images already recorded in popular-images.json, with visible activity subject captions and affiliate source links. Oaxaca and Amalfi inherited unrelated images (Chichen Itza and Santorini); these have been replaced with the first gallery photos from GetYourGuide products 439657 (Oaxacan cooking) and 932718 (Amalfi Monumental Garden), verified on their listing pages. Their source URLs, asset IDs and check dates are in featured-destinations.json. The same GetYourGuide partner image usage guidelines apply. Other original featured images are retained.
