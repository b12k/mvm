# **<div align="center">Monorepo Versions Manager</div>**

<div align="center">
  <img src="./logo.png" alt="Monorepo Versions Manager" width="350">
  <p>Triggers downstream releases when a monorepo dependency is released.</p>
</div>

`mvm-update` records the current package version in the `mvm.lock` of dependents that use `*` or
`workspace:*`. Commit those files with the upstream release so the change in each dependent can
trigger its own release. Dependency declarations in `package.json` stay unchanged. Run release jobs
sequentially when they share the same checkout.

See the [Turborepo + release-it demo](https://github.com/b12k/monorepo-semantic-releases) and
[Monorepo Semantic Releases](https://medium.com/valtech-ch/monorepo-semantic-releases-db114811efa5).

Requires Node.js 24 or newer.
