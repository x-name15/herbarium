# Contributing to herbarium

Thank you for considering a contribution. Please read this before submitting anything.

## Contact

Questions or design discussions: open a [GitHub Issue](https://github.com/x-name15/herbarium/issues).
For security issues, see [SECURITY.md](SECURITY.md).

---

## Development workflow

1. Fork the repository and clone it locally.
2. Install Go (1.26+) and Node.js (npm) for the desktop web interface.
3. Install dependencies:
   ```bash
   go mod download
   npm --prefix desktop/frontend install
   ```
4. Create a topic branch from `develop` using `<type>/<kebab-description>`.
5. Make your changes and read `docs/ARCHITECTURE.md` before adding new packages or dependencies.
6. Run the full verification pipeline:
   ```bash
   go vet ./...
   go test -race ./...
   npm --prefix desktop/frontend run typecheck
   npm --prefix desktop/frontend run test
   npm --prefix desktop/frontend run build
   go build ./cmd/herbarium
   ```
7. Open a Pull Request against `develop`.

---

## Commit conventions

- Code, comments, and documentation in **English**.
- Commit messages: clear and specific, imperative mood, <=72 chars.
- Follow Conventional Commits: `feat`, `fix`, `test`, `docs`, `chore`, `refactor`.
- Public APIs must be documented (Go doc comments in Go, TSDoc in TypeScript; see `docs/ARCHITECTURE.md`).
- TypeScript interfaces, enums, and type aliases live in `web/src/models` with Hungarian notation (`I*`, `E*`, `T*`).

---

## Pull Request checklist

- [ ] `go vet ./...` and TypeScript typecheck pass
- [ ] Frontend and Go binary builds succeed
- [ ] All Go and frontend tests pass (existing + new)
- [ ] New public APIs are documented
- [ ] Commit messages are in English and descriptive

---

Thank you for contributing.
