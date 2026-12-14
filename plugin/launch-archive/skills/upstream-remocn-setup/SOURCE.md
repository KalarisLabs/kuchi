# Source

Adapted from Remocn/remocn, commit dcb684f238c6217c7e6e6e96195d1b25def9a998.

Original skill name: setup
Source: https://github.com/Remocn/remocn/blob/dcb684f238c6217c7e6e6e96195d1b25def9a998/plugins/remocn/skills/setup/SKILL.md
License: MIT

Kuchi namespaces the skill identifier. The upstream instructions retain their original tool and provider requirements.

## Upstream frontmatter

The original frontmatter fields are recorded below. Kuchi uses the Agent Skills fields above for compatibility.

```yaml
---
name: upstream-remocn-setup
description: >
  Make a Remotion project ready for `npx shadcn add @remocn/<name>`: add the @remocn registry to
  components.json, the @/* path to tsconfig.json and the same alias to remotion.config.ts. Use
  before the first remocn component is installed into a project, or when shadcn add or the Remotion
  bundler can't resolve a remocn import.
---
```
