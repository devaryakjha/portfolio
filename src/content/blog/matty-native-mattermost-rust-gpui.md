---
title: "Building a native Mattermost client in Rust with GPUI"
shortTitle: "One message in Matty"
description: "How Matty reads Mattermost channels from SQLite, queues messages offline and handles the same post arriving over REST and WebSocket."
date: "2026-12-13T22:03:00.000Z"
updated: "2026-12-13T22:50:07Z"
---

[Matty](https://karyalabs.dev/matty/) is a desktop client for Mattermost that I built in Rust. It runs on macOS, Linux and Windows, and there is a web version too.

I wanted a Mattermost client that opened quickly, let me switch between channels without waiting for them to load again, and let me read my messages even when I didn't have an internet connection.

The desktop app is a single native process. The interface is built with GPUI, the UI framework behind Zed, and [gpuicn](https://karyalabs.dev/gpuicn/), a component library I maintain separately.

A large part of what makes Matty feel fast has very little to do with how the interface is drawn.

## Keeping a local copy

When you open a channel in Matty, the messages you receive are saved in a local SQLite database.

If you switch to another channel and come back, Matty already has those messages. It can draw the channel while it checks with Mattermost for anything newer.

The same applies when you quit the app and open it again.

This also gives Matty most of what it needs to work offline. The messages are already on your computer. Reading them doesn't require a connection to your server.

## How it is split

The desktop app is split into a few Rust crates.

- `matty-api` talks to Mattermost over REST and WebSocket.
- `matty-store` owns the SQLite database.
- `matty-sync` keeps the local copy up to date with the server.
- `matty-app` is the interface, built with GPUI and gpuicn.

The sync engine runs on its own thread. The interface sends it commands, such as opening a channel or sending a message, and subscribes to the changes it makes.

`matty-sync` has no dependency on GPUI. I can test how Matty handles messages, loses a connection and catches up again without opening a window.

## Sending a message offline

Reading messages offline is fairly straightforward once you have a local copy. Sending one takes a little more work.

When you send a message, Matty writes it to an outbox. It also adds a temporary copy to the channel so you can see what you just sent.

If you're offline, the message says **Will send when back online**. When the connection returns, Matty sends the messages waiting in the outbox, in order.

Files are a little different. Mattermost needs the files to be uploaded before the message that refers to them can be sent.

Matty saves the ID of each file as it finishes uploading. If you attach three files and the connection drops during the third upload, the first two don't have to be uploaded again.

## Receiving your own message

Mattermost has two ways of telling Matty that a message was sent.

The request that creates the message returns the saved post. The WebSocket connection also receives a `posted` event, just as it does when someone else sends a message.

Either one can arrive first.

Matty gives each outgoing message a `pending_post_id`. That lets it find the temporary copy it added to the channel earlier and replace it with the post Mattermost saved.

There is a [test in the sync engine](https://github.com/karyalabs/matty/blob/6f568105bcb0a8d5310272aeed78339aae339fdd/crates/matty-sync/src/outbox.rs) that tries different orders of the REST response and up to three copies of the WebSocket event.

Every combination has to leave the database in the same state.

- The channel has one message, with the ID Mattermost gave it.
- The outbox no longer has that message.
- The channel and member message counts have each gone up by one.

The last one is easy to miss. You can have a perfectly correct list of messages and still get the unread count wrong.

## What works offline

On desktop, you can read channels and threads you've already opened, write messages and attach files.

You can also open the last account you used without connecting to Mattermost at all.

```sh
matty --offline
```

Search, loading older messages that aren't on your computer, editing messages, reactions and pins still need the server.

The web version keeps the messages it has loaded for as long as the tab is open. It doesn't have the same persistent local copy as the desktop app.

## Try it

Matty is still in beta. It is an unofficial client and isn't affiliated with Mattermost.

- [Download Matty](https://karyalabs.dev/matty/)
- [Try the demo](https://demo.karyalabs.dev/matty/)
- [User guide](https://karyalabs.dev/matty/guide/)
- [Source](https://github.com/karyalabs/matty)

If a message goes missing, appears twice, or an unread count doesn't add up, [open an issue](https://github.com/karyalabs/matty/issues). Or email me at [me@aryak.dev](mailto:me@aryak.dev).
