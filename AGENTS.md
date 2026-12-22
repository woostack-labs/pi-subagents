# Contributing

A Pi extension in TypeScript, run directly by Node with no build step. [ARCHITECTURE.md](ARCHITECTURE.md) explains how it fits together, and [docs/releases.md](docs/releases.md) covers releases.

## Run and check

```sh
npm ci --ignore-scripts
npm run check          # lint, formatting, types, tests and an offline SDK run
npm run test:package   # packs it, installs it in a temporary directory and loads it in Pi
```

CI runs both on Node 22.19 and 24. `npm run lint:fix` and `npm run format` fix most style failures. For one test file, use `node --test test/<name>.test.ts`.

To try your checkout in Pi, remove the installed copy first, then:

```sh
pi -e /absolute/path/to/index.ts
```

Tests never call a real model. They use Pi's own SDK with scripted providers from `test/fixtures.ts`. To see the screens without a model, load `examples/controlled-fleet.ts` with a second `-e` in an empty directory, enter `fleet example` and open `/subagent-hub`.

## Rules

- Tool arguments, settings, commands, profile files and saved output are things people depend on. If a change breaks one, mark the pull request title with `!` and say what to do about it.
- Pull request titles use [Conventional Commits](https://www.conventionalcommits.org), such as `feat(hub): add collapsible output`. They appear in the release notes as written.
- Don't edit `CHANGELOG.md` outside a release pull request.
- Say each thing once in the documentation. `docs/` ships in the npm package, except `docs/releases.md`. README links to files that don't ship need a full GitHub URL.
