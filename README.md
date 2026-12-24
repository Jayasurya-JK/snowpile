# snowpile

A JavaScript snow effect: falling snow that piles up on your UI (chat bubbles, input boxes, cards, buttons) and turns into snowballs when you sweep it with the mouse or a finger. Canvas-based, one file, no dependencies, works with plain HTML, Angular, React and other frameworks. Made for Christmas, winter and holiday themes.

![Demo](demo.gif)

**[Live demo](https://jayasurya-jk.github.io/snowpile/)**

## Quick start (no install)

Paste this into any web page:

```html
<div data-snow style="margin:80px auto;width:300px;padding:16px;background:#333;color:#fff;border-radius:16px">Hello!</div>

<script type="module">
  import { startSnow } from 'https://cdn.jsdelivr.net/gh/Jayasurya-JK/snowpile@b9a7dee62405c090e8623bde0e705d3183f8b9b1/snowpile.js';
  startSnow({ color: '150,180,220' }); // remove the color option on dark pages
</script>
```

## Install

```bash
npm install github:Jayasurya-JK/snowpile
```

Or copy `snowpile.js` (and `snowpile.d.ts` for TypeScript) into your project.

## Use

Mark the elements that should collect snow with `data-snow`, then start it.

```html
<div class="message" data-snow>Hello!</div>
<input data-snow placeholder="Type a message" />

<script type="module">
  import { startSnow } from './snowpile.js';
  const snow = startSnow();
</script>
```

Module scripts need a web server; they don't load from a `file://` page.

Framework examples: [Angular](examples/angular.component.ts), [React](examples/react.jsx).

## Snowman

Add `data-snowman` next to `data-snow` to stand a snowman on that element. It stays in place while its head and eyes follow the pointer, and hovering it shows a × to close it.

```html
<form data-snow data-snowman>...</form>
```

To remember that a user closed it, listen for the event:

```js
document.body.addEventListener('snowman-close', () => localStorage.setItem('noSnowman', '1'));
startSnow({ snowman: localStorage.getItem('noSnowman') ? false : '[data-snowman]' });
```

## Options

```js
startSnow({ count: 40, maxDepth: 6 });
```

| Option | Default | What it does |
|---|---|---|
| `container` | `document.body` | Element the snow is drawn in |
| `surfaces` | `'[data-snow]'` | CSS selector for elements that collect snow |
| `count` | `70` | Number of falling flakes |
| `speed` | `0.8` | Fall speed multiplier |
| `color` | `'234,234,232'` | RGB values. Use `'150,180,220'` on light backgrounds |
| `maxDepth` | `11` | Maximum pile height in px |
| `pileRate` | `1` | How fast piles build up |
| `snowballs` | `true` | Pointer turns piles into snowballs |
| `snowman` | `'[data-snowman]'` | Surface the snowman stands on. `false` for none |
| `zIndex` | `9999` | z-index of the snow canvas |
| `respectReducedMotion` | `true` | Show nothing if the user prefers reduced motion |

## Controls

```js
snow.pause();   // freeze
snow.resume();  // continue
snow.clear();   // remove piled snow
snow.stop();    // remove everything
snow.showSnowman(); // bring back a closed snowman
```

## Good to know

- The snow canvas ignores pointer events, so clicks and typing work as usual.
- Elements scrolled out of a scrolling box stop showing their snow until they return.
- With a custom `container`, use one that doesn't scroll itself. Put scrolling content inside it.
- Calling `startSnow()` during server-side rendering does nothing.

## License

[MIT](LICENSE)
