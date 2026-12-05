# Quick start

MVM lets you compare what you **built** with what you last **released**. Try it in a disposable Git repository with Node.js 24+ and pnpm. This example needs no registry credentials.

```sh
mkdir mvm-demo
cd mvm-demo
git init
pnpm init
pnpm add -D @b12k/mvm
```

Create `mvm.config.json` next to `package.json`. Paths are relative to the package:

```json
{ "artifacts": ["dist"] }
```

Create a small build output and compare it:

```sh
mkdir dist
echo first > dist/output.txt
pnpm exec mvm changed --artifacts
# 0: there are files to release and no saved hash yet
```

Save this build as a baseline for the demo, then try the same command twice:

```sh
pnpm exec mvm seal
pnpm exec mvm changed --artifacts
# 1: the files still match the hash in mvm.lock

echo second > dist/output.txt
pnpm exec mvm changed --artifacts
# 0: the file contents changed
```

`changed` only reads; `seal` writes `mvm.lock`. In a real release, seal **after** publishing, and commit the lock so the next checkout has the same baseline.

**Next:** [Release one package](./single-package.md) to gate a publish on this comparison, or [release dependent packages](./monorepo.md) to carry versions between workspaces.
