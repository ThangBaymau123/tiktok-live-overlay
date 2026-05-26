import { vlrConnect, vlrAvatar, vlrPreview, vlrFormat } from "/shared/ws.js";

vlrPreview();

const MAX = 6;
const TTL = 5000; // ms each event card stays on screen
const stream = document.getElementById("stream");

vlrConnect({
  onEvent: (msg) => {
    switch (msg.type) {
      case "follow": return push(buildEvent(msg.user, "is-follow", "followed", null));
      case "share":  return push(buildEvent(msg.user, "is-share",  "shared",
                                  msg.users_joined > 0 ? `+${msg.users_joined}` : null));
      case "join":   return push(buildEvent(msg.user, "is-join",   "joined",
                                  msg.member_count > 0 ? vlrFormat(msg.member_count) : null));
    }
  },
});

function buildEvent(user, klass, verb, extra) {
  const el = document.createElement("div");
  el.className = `event ${klass}`;

  const avatar = document.createElement("div");
  avatar.className = "avatar-mini";
  const inner = vlrAvatar(user);
  while (inner.firstChild) avatar.appendChild(inner.firstChild);

  const name = document.createElement("span");
  name.className = "name";
  name.textContent = user?.nickname || user?.unique_id || "anon";

  const v = document.createElement("span");
  v.className = "verb";
  v.textContent = verb;

  const dot = document.createElement("span");
  dot.className = "icon";

  el.append(avatar, name, dot, v);
  if (extra) {
    const ex = document.createElement("span");
    ex.className = "extra";
    ex.textContent = extra;
    el.append(ex);
  }
  return el;
}

function push(el) {
  stream.appendChild(el);
  while (stream.children.length > MAX) {
    const oldest = stream.firstElementChild;
    oldest.classList.add("bye");
    setTimeout(() => oldest.remove(), 280);
  }
  setTimeout(() => {
    el.classList.add("bye");
    setTimeout(() => el.remove(), 280);
  }, TTL);
}
