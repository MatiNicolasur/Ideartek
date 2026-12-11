# AGENTS.md — Harness y agentes

## Ámbito

Este repositorio contiene únicamente `web/`, la web de Ideartek (Next.js +
React + Anime.js v4 + Three.js). No hay archivos de harness ni de otros
proyectos: **no crear ni deducir otros repositorios dentro de este árbol.**

## Fuente de verdad

| Qué | Dónde |
|---|---|
| Identidad, dirección artística y reglas del proyecto | skill `ideartek-awwwards` |
| Código de la web | `web/` |
| Comandos de trabajo | `web/package.json` |

## Skills

| Skill | Descripción | Archivo |
|---|---|---|
| `react-reversible` | Estado, composición y movimiento de dos direcciones en React: una sola fuente de verdad, inversión por CSS y `reverse()` sin saltos | `~/.codex/skills/react-reversible/SKILL.md` |
| `ideartek-awwwards` | Identidad visual, contenido y reglas de interacción de la web de Ideartek | `~/.codex/skills/ideartek-awwwards/SKILL.md` |
| `awwwards-motion` | Coreografía de entrada y revisión de movimiento con estándar de premio | `~/.agents/skills/awwwards-motion/SKILL.md` |

## Comandos

```bash
cd web
npm run dev      # servidor de desarrollo en http://127.0.0.1:5173
npm run build    # build de producción
npm run lint     # eslint
npx tsc --noEmit -p tsconfig.json
```
