# Shinobi Duel

Juego de combate por turnos 2D en el navegador (HTML5, CSS3 y JavaScript puro, sin librerías) con personajes de Naruto.

## Modos de juego
- **📖 Modo Historia:** cada uno de los 8 personajes tiene **su propia historia** (6 capítulos, su propio reparto de rivales y aliados). Hay diálogos, decisiones que suben *Lazos* o *Poder* (y mejoran tus estadísticas), decisiones que modifican tus estadísticas y finales y **3 finales** distintos por personaje (24 en total).
- **🏆 Torneo:** 5 combates seguidos contra rivales aleatorios. Los nombres y retratos permanecen ocultos hasta el inicio de cada combate; los diálogos ofrecen pistas.

Las campañas adaptan acontecimientos del anime con diálogos originales, duelos simbólicos o ficticios cuando faltan personajes del plantel y finales alternativos.

## Cómo jugar
Los módulos ES y `fetch` necesitan un servidor local: **Live Server** en VS Code, o `python -m http.server` y abrir http://localhost:8000.

## Arquitectura (POO)
| Clase | Responsabilidad |
|---|---|
| `Game` | Orquesta los modos y el flujo de pantallas |
| `StoryManager` | Ejecuta la historia descrita en `data/story.json` (diálogos, decisiones, combates, ramas y finales) |
| `BattleSystem` | Reglas del combate; devuelve eventos, no toca el DOM |
| `Fighter` / `Skill` | Estado de un personaje y datos de una habilidad |
| `EnemyAI` | Decide la acción del rival |
| `DialogueManager` | Diálogos con efecto máquina de escribir |
| `UIManager` | Todo el DOM: pantallas, barras, animaciones, decisiones |
| `AudioManager` | Efectos de sonido con Web Audio |

La historia está separada del código: `data/story.json` define capítulos, decisiones, requisitos y finales.

## Créditos
- Naruto y sus personajes © Masashi Kishimoto / Shueisha. Proyecto educativo sin ánimo de lucro.
- Imágenes de personajes (`assets/characters/`): [añade aquí la web y el autor de cada una].
- Sonidos generados con Web Audio, sin archivos de audio externos.
