---
title: "Bringing shadcn/ui to Rust with gpuicn"
shortTitle: "shadcn/ui in Rust"
description: "Build a native GPUI app in Rust, edit a button in your own source tree and use gpuicn diff to see which changes an update would undo."
date: "2026-12-13T22:04:00.000Z"
updated: "2026-12-13T22:50:07Z"
---

[gpuicn](https://karyalabs.dev/gpuicn/) is a collection of UI components for building native apps in Rust with GPUI.

It follows the same idea as shadcn/ui. You pick the components you need, add them to your project and get the source code for each one.

I also use it in [Matty](/projects/matty/), my Mattermost client.

There are 71 components in the current release, from buttons, inputs and dialogs to sidebars, resizable panels and virtual lists.

## Why the source matters

Say you're building an app and the button in your component library is almost what you need.

The colours are right, the hover and pressed states work, and it handles keyboard input. You just want a slightly smaller button than the smallest size the library offers.

You can ask the library to add another size, wrap the button, or maintain a fork.

What I like about shadcn/ui is that the button is already in your project. You open the file and change it.

That is the part I wanted to bring to GPUI.

## What gpuicn builds on

GPUI is the UI framework behind Zed. [GPUI Kit](https://github.com/longbridge/gpui-kit) builds a set of controls on top of it.

gpuicn uses those controls, adds the styling and theme system, and provides larger components for building desktop applications.

The current release, `0.14.2`, uses GPUI Kit `0.13.0` and its pinned version of GPUI, `gpui-pre` `0.3.16`.

The versions matter if you already have a GPUI app. The app and its components need to agree on the GPUI types they use.

## Adding a component

The CLI is written in Rust. You install it with Cargo.

```sh
cargo install gpuicn-cli --version 0.14.2 --locked
```

To start a new app:

```sh
gpuicn new my-app
cd my-app
cargo run
```

This creates a Rust project with a window, a button, the Geist fonts, Lucide icons and a light and dark theme.

The button is in `src/ui/button.rs`.

To add a sidebar and a dialog:

```sh
gpuicn add sidebar dialog
```

The CLI adds `sidebar.rs` and `dialog.rs`, along with the other components and shared files they use. It updates `src/ui/mod.rs` so the app can import them.

If you already have a project, `gpuicn init` sets it up in place.

## Keeping your changes

Copying the source into an app comes with a problem. The next release of the library might fix something in a file you've already changed.

gpuicn keeps track of the components installed in your project. You can see which ones differ from the registry with:

```sh
gpuicn status
```

For example, in a project with a sidebar and a dialog, changing the default button height from 32 to 34 in `button.rs` gives the following result.

```text
button       differs: button.rs
dialog       differs: button.rs
input        differs: button.rs
menu         differs: button.rs
sidebar      differs: button.rs
```

All five components use the same file. There is only one copy of the button to maintain.

To see what taking the registry's version would change:

```sh
gpuicn diff button
```

Adding another component keeps your local edits. Replacing them requires an explicit `--overwrite`.

## Using it as a crate

I don't always want to keep the source of every component in an app.

Matty, for example, uses gpuicn as a Cargo dependency. Its [UI module](https://github.com/karyalabs/matty/blob/master/crates/matty-app/src/ui/mod.rs) is one line of Rust.

```rust
pub use gpuicn::*;
```

The CLI supports this too.

```sh
gpuicn new my-app --crate
```

Every component comes from the crate until you want to change one.

```sh
gpuicn eject button
```

That copies the button into `src/ui/button.rs`. The rest of the components continue to come from the crate.

The code that uses the button stays the same.

```rust
use ui::button::Button;
```

If you decide you don't need your own copy anymore, `gpuicn remove button` goes back to the one in the crate.

## Themes

The theme is shared by all the components.

You can pick one of the base colours, change the corner radius and set the appearance from the CLI.

```sh
gpuicn theme set --base-color zinc --radius 0.5rem
```

You can also import a theme you've made in the shadcn theme editor or tweakcn.

```sh
gpuicn theme import theme.css
```

The theme lives in `assets/theme.css`. The CLI generates the Rust code the app uses from it.

## Where it stands

gpuicn is experimental. The APIs and styling can still change between releases.

It requires Rust 1.100 or newer. The [installation guide](https://karyalabs.dev/gpuicn/installation/) covers the platform-specific dependencies.

You can browse the components and try them in your browser without installing anything.

- [Component catalog](https://karyalabs.dev/gpuicn/components/)
- [Icon browser](https://karyalabs.dev/gpuicn/icons/)
- [Themes](https://karyalabs.dev/gpuicn/theming/)
- [Source](https://github.com/karyalabs/gpuicn)

## Feedback

If you use gpuicn in your own app, I'd love to see what you're building. If a component is missing something you need, [open an issue](https://github.com/karyalabs/gpuicn/issues). Or email me at [me@aryak.dev](mailto:me@aryak.dev).
