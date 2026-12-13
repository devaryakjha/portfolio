---
title: "Building a native Mattermost client in Rust with GPUI"
shortTitle: "One message in Matty"
description: "How Matty reads Mattermost channels from SQLite, queues messages offline and handles the same post arriving over REST and WebSocket."
date: "2026-12-13T22:03:00.000Z"
---

Type `hello` in [Matty](/projects/matty/) and press Enter. It shows up in the channel. Mattermost sends the post back to you twice.

You should still see one `hello`.

Matty is a native Mattermost client I built in Rust with GPUI and [gpuicn](/projects/gpuicn/). The desktop app runs in one process. It has a local copy of your recent messages, so switching back to a channel you've already opened doesn't have to wait for your server.

That local copy is also where the first `hello` comes from.

## What GPUI knows about a send

The window is in `matty-app`. The REST and WebSocket clients are in `matty-api`, and `matty-store` owns the SQLite cache. In between is [matty-sync](https://github.com/karyalabs/matty/tree/6f568105bcb0a8d5310272aeed78339aae339fdd/crates/matty-sync). It has no GPUI dependency.

On desktop the sync engine runs on its own thread. The app gets a `SyncHandle`. It sends commands one way and subscribes to changes coming back the other way.

There's a small detail in [the handle](https://github.com/karyalabs/matty/blob/6f568105bcb0a8d5310272aeed78339aae339fdd/crates/matty-sync/src/bridge.rs) that's easy to miss.

```rust
pub fn send(&self, command: Command) -> bool {
    self.messages.send(Message::Command(command)).is_ok()
}
```

A `true` here means the command made it into the queue. You could have your Wi-Fi turned off and still get `true`.

## Where the first copy goes

[The outbox](https://github.com/karyalabs/matty/blob/6f568105bcb0a8d5310272aeed78339aae339fdd/crates/matty-sync/src/outbox.rs) keeps the outgoing message. Matty also writes a post the channel can display immediately. Mattermost hasn't given it an ID yet, so I use the pending post ID for both.

Even the time on that row needs a little care. Say your computer is a minute behind the server. If I give the post your computer's time, the message you just sent can show up several messages up the channel.

```rust
let create_at = outgoing
    .created_at
    .max(posts::newest_create_at(conn, &outgoing.channel_id)? + 1);
```

The temporary row goes after the newest post Matty has for that channel. Once the server answers, the server's post takes its place.

## Which answer comes first?

The request to create the post returns the saved post. The WebSocket connection also gets a `posted` event for the same message, just as it would for somebody else's message.

If the event gets there first, [the event handler](https://github.com/karyalabs/matty/blob/6f568105bcb0a8d5310272aeed78339aae339fdd/crates/matty-sync/src/events.rs) recognises the pending ID. Matty can take the message out of the outbox and show the server's copy. By the time the request finishes, the channel has already counted that post.

If the request finishes first, the event that follows has the same server ID. There's still only one row to show.

I can test this without running Mattermost or opening a window. From the Matty repo, run

```sh
cargo test --locked -p matty-sync any_interleaving_leaves_exactly_one_row
```

The test queues `hello` with the ID `me:1`. It varies where the REST answer lands among zero to three WebSocket events. At the end there's one post with the server's ID and nothing left in the outbox for `me:1`. It checks the channel and member counts too. Both have to be one. You can get the message list right and still get the counts wrong.

## What works offline

Open a few channels on desktop, quit Matty and run `matty --offline`. You can read the copy it kept for the last account. A channel you've never loaded won't suddenly have a history.

If the connection drops while you're writing, you can still send a message and attach files. Matty shows **Will send when back online**. It uploads the files one at a time when you're back and saves each file ID as it comes in. If the third upload fails, retrying doesn't have to upload the first two again.

Search, older messages you haven't loaded, reactions and edits still need the server. The browser build keeps what you've loaded for the life of the tab.

[Get Matty](https://karyalabs.dev/matty/) · [Web and offline guide](https://karyalabs.dev/matty/guide/web/) · [Source](https://github.com/karyalabs/matty)
