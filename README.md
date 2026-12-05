# 📦 Monorepo Versions Manager

![Monorepo Versions Manager logo](./logo.png)

MVM answers two release questions: **did this package's build change?** and **which version of a workspace dependency should I publish with?** It saves the answers in a per-package `mvm.lock` that you commit to Git.

## Install

Use Node.js 24 or newer. Install MVM as a development dependency:

```sh
npm install -D @b12k/mvm
```

With pnpm, use `pnpm add -D @b12k/mvm` in a single package or `pnpm add -Dw @b12k/mvm` at a workspace root.

## Documentation

- [Quick start](https://mvm.b12k.com/) — compare two builds without publishing anything.
- [Release one package](https://mvm.b12k.com/single-package.html) — skip a publish when the artifacts are unchanged.
- [Release dependent packages](https://mvm.b12k.com/monorepo.html) — publish a dependency version while keeping workspace placeholders in Git.
- [Turborepo and release-it](https://mvm.b12k.com/turborepo.html) — automate the monorepo workflow.

[CLI](https://mvm.b12k.com/cli.html) · [Configuration](https://mvm.b12k.com/configuration.html) · [JavaScript API](https://mvm.b12k.com/api.html)
