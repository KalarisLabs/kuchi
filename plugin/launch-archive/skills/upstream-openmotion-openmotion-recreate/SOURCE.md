# Source

Adapted from nexu-io/openmotion, commit e71c2b6c21e99085bcd6e338b6f3af7a5b37a18c.

Original skill name: openmotion-recreate
Source: https://github.com/nexu-io/openmotion/blob/e71c2b6c21e99085bcd6e338b6f3af7a5b37a18c/skills/openmotion-recreate/SKILL.md
License: Apache-2.0

Kuchi namespaces the skill identifier. The upstream instructions retain their original tool and provider requirements.

## Upstream frontmatter

The original frontmatter fields are recorded below. Kuchi uses the Agent Skills fields above for compatibility.

```yaml
---
name: upstream-openmotion-openmotion-recreate
description: >-
  Recreate a reference video (a link or file) as the user's own film with OpenMotion: rebuild it as an
  editable OpenMotion project and hand it over open in the editor, keeping the original content or
  swapping in the user's copy, brand and assets. This includes small edits to
  the user's own finished video when no editable project for it exists. "Make one like this" and "I
  want this feel" both count as recreation. In a workspace with the user's product material, a bare
  link alone means "make one like this for us". References that also contain portraits, product
  photography, live-action or AI footage, narration or music are in scope: those parts use configured
  media generation while the structure stays editable. Not for only analysing or discussing a video. Use
  openmotion-director when the reference is only inspiration for an original film,
  openmotion-template-to-video for an existing template, openmotion-production for edits to an existing
  editable OpenMotion project, and openmotion-video-to-template for a reusable template package.
---
```
