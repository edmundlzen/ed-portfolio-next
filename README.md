# edmundlzen.dev

My portfolio. The homepage is a 3D office you scroll or walk through, with each project in its own glass case. There is also a plain [2D version](https://edmundlzen.dev/2d).

Some projects have a "How it works" page with something to try, such as [PanduLink](https://edmundlzen.dev/pandulink) and [StratViz](https://edmundlzen.dev/stratviz). [How this was made](https://edmundlzen.dev/this-site) covers the site itself.

## Built with

- Next.js 13 (Pages Router), React and TypeScript
- WebGL for the 3D office, with its own renderer and shaders
- Tailwind CSS and Framer Motion

## Run it

```bash
npm install
npm run dev
```

Then open [localhost:3000](http://localhost:3000). It needs no secrets.

## Where things are

- `src/data`: the text for the projects and their "How it works" pages
- `src/world`: the 3D office
- `src/figures`: the things you can try on the project pages
- `scripts`: builds the résumé, the favicon and the baked lighting
- [`STYLE.md`](STYLE.md): how the site should look and read
