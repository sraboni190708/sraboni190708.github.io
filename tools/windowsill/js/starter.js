// The notes a new visitor finds.
const pad = x => String(x).padStart(2, '0'), d = new Date(), day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform), C = MAC ? '⌘' : 'Ctrl', A = MAC ? 'Control' : 'Alt', T = '```';
// The welcome note is the manual. It lives apart from everyone's own notes, so it can be changed, put away and reset freely.
export const GUIDE = { title: 'Welcome to your windowsill', body: `Pull up a chair. This is a real note, and you can’t break it. Scribble on it, or delete the lot. Once you change something, **Reset this note** shows up at the bottom. If you throw it away, **Welcome note** in the ••• menu brings it back.

![The view on an easy day](img/welcome.webp)

> [!tip] Three things to know first
> Type \`/\` on a new line to add anything.
> Select some words to format them.
> Press **${C} K** to find anything, even words inside your notes.

## Try it right here

- [x] Open this note
- [ ] Check this box
- [ ] Select **these words** and pick a format
- [ ] Click into the table below and change a cell
- [ ] Change the theme with the little landscape button, up top

## Writing

It’s all Markdown, but the symbols hide until your cursor comes near. They also wait until you’ve finished selecting, so nothing jumps under your mouse. You can type them, or never think about them and use \`/\` instead.

| Type this | You get |
| --- | --- |
| \`#\` up to \`######\` | Headings, from big to small |
| \`-\` or \`1.\` | A list. Tab moves a line in, Shift Tab moves it out. If it has gaps you don’t want, right click it |
| \`- [ ]\` | A to-do |
| \`>\` | A quote |
| \`> [!note]\` | A colored box, like the one up there. Try tip or warning, too |
| \`**bold**\` and \`*italic*\` | **bold** and *italic* |
| \`==highlight==\` | ==highlight== |
| \`~~crossed out~~\` | ~~crossed out~~ |
| \`---\` | A divider, drawn to match your theme |
| \`/date\` or \`/time\`, then a space | Today’s date, or the time |

Three backticks make a code block, with colors and a copy button:

${T}js
const today = 'a good day to write'
${T}

## Pictures, music and links

- Paste or drop a picture anywhere. Drag its edge to resize it.
- Paste a link from YouTube, Spotify, SoundCloud, Apple Music, Vimeo, Loom, Figma, CodePen, Pinterest or Google Docs on an empty line, and it opens right in the note.
- Type \`[[\` to link to another note. \`![[Name of a note]]\` shows that whole note inside this one.
- Write \`#ideas\` anywhere to tag a note. Search for \`#\` to see every tag.
- Want a date, a status or anything else at the top? Choose **Add properties** in the ••• menu.

---

## Finding things

- **${C} K** searches the names of your notes and everything in them, with the words in any order. It runs commands as well, so try typing “theme” or “export”.
- **${C} F** finds words in the note you’re in, and **${MAC ? '⌘ ⌥ F' : 'Ctrl H'}** replaces them. Drag the box out of the way if it covers something.
- If you know regular expressions, the \`.*\` button in that box turns them on. If you don’t, you’ll never need it.
- The panel button, top left, has your folders, tags, calendar and trash. Drag notes and folders to move them, and sort them with the button beside **Notes**. The trash keeps things for 30 days.
- To move, export or trash several notes at once, hold **${C}** or **Shift** and click them in the panel. On a phone, choose **Select several** in a note’s menu.
- Long note? The small dashes in the page’s left margin open into a list of its headings. On a phone, that list is in the ••• menu.
- Right click almost anything for a menu: words, links, tables, notes, folders, even the view. Items with an arrow open to the side when you rest on them. For spelling fixes, hold Shift while you right click.
- Your open notes wait beside the page as bookmarks. If you’d like tabs, books or a pile of paper, change it in settings, under **Page**.

## Every day

- **Daily notes:** press **${C} ${MAC ? '⇧' : 'Shift'} D**, or pick a day in the calendar. You can choose their folder and a note to start from under **Daily**.
- **Inbox:** press **${C} ${MAC ? '⇧' : 'Shift'} I**, type whatever is on your mind and press Enter. It lands in a note called Inbox, and you stay where you were.
- **Focus:** there’s a timer, **Dim other text**, which leaves only the paragraph or line you’re on at full strength, and an “only forward” mode for messy first drafts.

## Make it yours

The landscape button, up top, opens your settings.

- **Theme:** every theme comes with its own window, bullets, dividers and sound. You can switch the window off, change the colors, use your own photo, or write on dots or a grid.
- **Page:** the font, the text size, and how your open notes look.
- **Sound:** rain, waves, brown noise and more, mixed the way you like, and keyboard sounds from creamy to typewriter.

A few extras start switched off, under **Page**, then **Advanced**:

- **Templates** puts your own notes in the \`/\` menu.
- **Word goals** gives any note a target and a quiet progress bar.
- **Replace in all notes** does what it says, with a preview and an undo.
- **Paragraph as a picture** turns the text you select into an image on your theme, ready to post.

---

## Where your notes live

You choose. Press the name at the top of the notes panel to switch between them:

- **This browser** is where you start. Everything saves by itself, and nothing leaves your device.
- **A folder on your computer.** Choose **Open a folder**, and every edit saves straight to the real files. An Obsidian vault works, too. You’ll need Chrome, Edge or Opera for this one.
- **A GitHub repository.** Choose **Sync with GitHub** and follow the steps. It syncs every 5 minutes, and **${C} S** syncs right away. If you changed the same line in two places, you get both, one after the other.

The line at the bottom of the page always says where your note is saved. Done with a folder or repository? **Remove from this list** makes the app forget it, and your files stay where they are.

> [!warning] If your notes are only in this browser
> Closing the tab is fine. Clearing your browser’s data for this site is not. That would take your notes with it, so keep a copy somewhere else.

**Import and export**, at the bottom of the notes panel, saves everything as one file, theme and settings included. It can also turn it all into a code to paste into another browser.

## On a phone

Swipe right for your notes and left for the ones you have open. Add this page to your home screen and it opens like an app, even without internet.

## Shortcuts

| When you want to | Press |
| --- | --- |
| Find a note or a command | ${C} K |
| Find words in this note | ${C} F |
| Find and replace | ${MAC ? '⌘ ⌥ F' : 'Ctrl H'} |
| Start a new note | ${A} N |
| Open today’s note | ${C} ${MAC ? '⇧' : 'Shift'} D |
| Drop a line in your inbox | ${C} ${MAC ? '⇧' : 'Shift'} I |
| Close this note (it stays in your notes) | ${A} W |
| Bold or italic | ${C} B or ${C} I |
| Link the selected words | ${C} K |
| Jump to an open note | ${A} 1 to 9 |
| Save, and sync with GitHub | ${C} S |
| Show or hide the notes panel | ${C} \\ |
| Check off a to-do | ${C} Enter |

That’s everything. Now make a mess of this page.
` };
export const STARTER = [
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
