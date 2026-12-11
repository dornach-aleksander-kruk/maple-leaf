# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

### Fixed

### Changed

### Removed

## [1.0.0] - 2026-12-11

First stable version: an MCP server for Joplin over stdio, talking to the
Joplin Data API.

### Added

- Notebooks: `list_notebooks`, `create_notebook`, `delete_notebook`
- Notes: `search_notes`, `get_note`, `create_note`, `update_note`,
  `move_note`, `delete_note`
- To-dos: `list_todos`, `create_todo`, `update_todo`, `delete_todo`
- Tags: `list_tags`, `tag_note`, `untag_note`, `delete_tag`
- Trash: `list_trash`, `restore_from_trash`
- Deleting always asks the user to confirm through MCP elicitation, asks again
  when a notebook still has notes, and refuses when the client can't elicit.
  Notebooks, notes and to-dos go to Joplin's trash; `delete_tag` only deletes
  tags no note uses
- `update_note` asks to confirm before replacing a whole body and refuses to
  save over edits made in Joplin after the note was read
- `create_notebook`, `create_note` and `create_todo` refuse duplicates in the
  same place and point to the existing item
- Clear errors when Joplin is unreachable or the token is wrong
- Published to npm: harnesses start it with `npx -y maple-leaf`
- Install guides for Claude Code, OpenCode and VS Code (GitHub Copilot)
- Unit tests, e2e tests against a throwaway Joplin in Docker
  (Testcontainers), and CI on GitHub Actions

[Unreleased]: https://github.com/dornach-aleksander-kruk/maple-leaf/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/dornach-aleksander-kruk/maple-leaf/releases/tag/v1.0.0
