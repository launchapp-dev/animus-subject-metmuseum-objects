# animus-subject-metmuseum-objects

Metropolitan Museum of Art collection object subject backend plugin for Animus.

This plugin uses the public Met Museum Collection API search and object endpoints to expose collection objects as Animus subjects.

## Usage

```sh
animus plugin install launchapp-dev/animus-subject-metmuseum-objects
```

Optional environment:

- `METMUSEUM_QUERY`: object search query, default `sunflowers`
- `METMUSEUM_API_URL`: API base URL, default `https://collectionapi.metmuseum.org/public/collection/v1`
- `METMUSEUM_LOCAL_QUERY`: local post-fetch text filter
- `METMUSEUM_LIMIT`: max objects from 1 to 50, default `10`
- `METMUSEUM_HAS_IMAGES`: require images in search results, default `true`
- `METMUSEUM_DEPARTMENT_ID`: optional department ID filter

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run manifest
```
