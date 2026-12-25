// The notes a new visitor finds. Safe to delete.
const pad = x => String(x).padStart(2, '0'), d = new Date(), day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const STARTER = [
  { title: 'Welcome to your windowsill', folder: '', body: `Pull up a chair. This is a real note, so change anything you like.

Select some words and a small toolbar floats up. Type \`/\` for headings, tables, pictures and more. The Markdown symbols hide themselves until your cursor comes near, so you get **bold**, *italics* and ==highlights== without the clutter.

![The view on an easy day](seaside.png)

## Try these

- [x] Open this note
- [ ] Pick a theme with the little landscape button, up top
- [ ] Turn on keyboard sounds or a focus timer, in the same place
- [ ] Type \`[[\` to link a note, like [[Sunday reset]]
- [ ] Paste a YouTube or Spotify link on an empty line
- [ ] Give something a tag, like #slow-mornings

> [!note] Where your notes live
> Inside this browser, on this device. Closing the tab is fine. **Import and export**, in the notes panel, explains what isn’t, and saves a copy of everything.

| When you want to | Press |
| --- | --- |
| Find a note or a command | Ctrl or ⌘ + K |
| Start a new note | Alt or ⌥ + N |
| Tick off a to-do | Ctrl or ⌘ + Enter |
` },
  { title: 'Sunday reset', folder: 'Home', body: `---
tags: [slow-mornings, home]
date: ${day}
---

A small list for a clear head. #home

- [ ] Fresh sheets
- [ ] Water the plants
    - [ ] The fern by the sink first
- [ ] Reply to the message I keep avoiding
- [ ] Something warm for dinner

> The week can start tomorrow.

More about this place in [[Welcome to your windowsill]].
` },
  { title: 'Lovely things', folder: 'Home', body: `A list that only gets longer.

1. The first page of a new notebook
2. Rain when there is nowhere to be
3. Someone saving you the last piece

---

Songs, films and pictures can live here too. Paste a link on its own line and it opens right in the note.
` },
];
