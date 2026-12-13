---
title: "Bringing shadcn/ui to Rust with gpuicn"
shortTitle: "shadcn/ui in Rust"
description: "Build a native GPUI app in Rust, edit a button in your own source tree and use gpuicn diff to see which changes an update would undo."
date: "2026-12-13T22:04:00.000Z"
---

I changed the height of a button by two pixels. `gpuicn status` told me I'd changed the button, dialog, input, menu and sidebar.

I had edited one line in one file.

That's a fairly good way to explain what I took from shadcn/ui when I built [gpuicn](/projects/gpuicn/). You add a component to your app and get the source. You can open the file, change a number and carry on. The interesting bit is what happens the next time you add something that needs the same file.

## Start with the button

This is for gpuicn 0.14.2. You'll need Rust 1.100 or newer. On macOS you also need Xcode's Metal toolchain. The [installation page](https://karyalabs.dev/gpuicn/installation/) lists the packages for Linux.

```sh
rustc --version
cargo install gpuicn-cli --version 0.14.2 --locked
gpuicn new notes --base-color zinc
cd notes
cargo run
```

The starter app opens a window with a button that counts clicks. Close it and open `src/main.rs`. This is the part that changes the count.

```rust
.on_click(cx.listener(|this, _, _, cx| {
    this.count += 1;
    cx.notify();
}))
```

The count belongs to the view. The button gets its label from that count each time the view renders. The button itself lives in `src/ui/button.rs`.

The app is native Rust all the way down to the window. GPUI Kit supplies the controls gpuicn builds on. This release uses GPUI Kit 0.13.0 with `gpui-pre` 0.3.16. If you're adding gpuicn to an existing app, check those two versions first. Two copies of GPUI can give you two different Rust types with the same name.

## Add a sidebar and a dialog

```sh
gpuicn add sidebar dialog
gpuicn status
```

Look in `src/ui` again. There's a `sidebar.rs` and a `dialog.rs`. There's also an `input.rs`, a `menu.rs`, a `kbd.rs` and a few more files. The CLI copies what the components use. You still have to put the sidebar and dialog in your view.

Now open `src/ui/button.rs`. Find the `Self::Default` arm that builds the button's metrics. Change the first argument from `32.0` to `34.0`.

```rust
Self::Default => ButtonMetrics::new(34.0, 10.0, 6.0, radius, 14.0, false),
```

That's the height. Run these from the app directory.

```sh
gpuicn status
gpuicn diff button
cargo check
```

Five entries in the status output now say `differs: button.rs`. They all share the same copy. You don't have five edits to go through.

There's a detail worth knowing about the diff. The local file is on the left and the registry is on the right. The line with `34.0` has a minus next to it. The line with `32.0` has a plus. It's showing what you'd lose by taking the registry copy.

I keep the change in the app. A regular `gpuicn add` keeps local edits. Passing `--overwrite` gives you the registry's version again.

## What I'd put in the theme

A different corner radius across the app is a theme change. I wouldn't go through every button, input and dialog to set it.

```sh
gpuicn theme set --radius 0.5rem --appearance dark
```

That updates `assets/theme.css` and `src/ui/app_theme.rs`. You can also [import a shadcn theme](https://karyalabs.dev/gpuicn/theming/) with `gpuicn theme import theme.css`. The app reads the generated theme in Rust.

## If you only want to edit one component

Start a fresh app with `gpuicn new notes --crate` instead. It uses the crate for the components. When you need the button's source, run `gpuicn eject button` inside the app.

Either way, the import in the view is the same.

```rust
use ui::button::Button;
```

That's the part I like. Changing the height of a button shouldn't also mean changing every file that uses it.

[Browse the components](https://karyalabs.dev/gpuicn/components/) · [Lucide icons for GPUI](https://karyalabs.dev/gpuicn/icons/) · [Source](https://github.com/karyalabs/gpuicn)
