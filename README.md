# Window Trace

**Find missing tabs after a partial Firefox or Zen restore.** Compare backup copies, hide links you already have and export the ones you choose as bookmarks. A single Firefox file can sometimes hold both the current session and an earlier one.

[Try two fictional examples](https://genomics-dot.github.io/window-trace/) without downloading anything. The preview accepts no files. Use the offline version below for private backup copies.

[**Download Window-Trace.html**](https://github.com/genomics-dot/window-trace/raw/refs/heads/main/Window-Trace.html) and open the saved file in your browser. No extension, server or build step. You can also [inspect the standalone source](Window-Trace.html).

**Experimental.** Try the fictional examples first. Use copies only and keep your originals private. Firefox wrote and imported the test data in an isolated check. Zen and the embedded-session comparison still need real-browser verification.

## Try it without a backup

Choose **Try one Firefox file**. In this example the file contains 500 earlier addresses and 25 open ones. They share 20 addresses, leaving 480 earlier-only candidates. The search for “rail” finds the timetable, tickets and map. Switch **Look in** to **Open tabs & pins** to see the news page that stayed open. **Embedded previous tabs** shows all four rail pages.

![Synthetic Firefox file with 25 open addresses and 500 earlier ones. Three earlier rail pages are checked for bookmark export.](example.png)

- **Try a fictional trip** searches three copies for an observatory. Monday has the tickets, Tuesday has the hours, and both have the bus. Expand a row to see the source of each occurrence.
- **Try 305 tabs** starts with 305 old links and 207 after a fictional restart. Only 204 overlap. The comparison shows the 101 older links missing from the newer file. Click **Undo exclusion** to bring back all 308 distinct links.

## How to compare your backups

An older address might be something you closed deliberately. A file with more links may contain mostly old clutter. A blank result can mean a wrong exclusion, a skipped file or a link that was never saved. Check **File details and skipped records**.

**Only one Firefox file?** Firefox can save a [deferred previous session](https://wiki.mozilla.org/Firefox/session_restore) inside the same file. If Window Trace finds readable links there, it shows the count and offers **Show earlier links** when there is a difference. This clears the search and selection. To see all earlier links, choose **Embedded previous tabs** under **Look in**. Normal open-tab results stay separate.

This comparison matches exact address and container pairs within each file. When examining one file you can hide addresses still open in a different container. With multiple files, expand a result to check that information for each occurrence. If a pair appears only in the earlier part of file A, it remains in the results even when open in file B. An unreadable open tab can make a link look missing. Only the first level of `lastSessionState.windows` is checked. The reader skips nested saved groups, closed records, deeper snapshots and crash recovery forms. It never inspects your running browser.

1. Start with the browser's own [Firefox recovery guide](https://support.mozilla.org/en-US/kb/how-restore-browsing-session-backup) or [Zen recovery guide](https://docs.zen-browser.app/user-manual/window-sync). A native restore can bring back more than a list of links.
2. The input format is a copy of a session file, such as Firefox's `recovery.jsonlz4` or Zen's dated `zen-sessions-…jsonlz4`. Keep originals untouched. Only compare files from one profile.
3. Choose **Open tabs & pins**, **Saved groups** or **Closed items**. Search by title, group name, recognized Zen pin name or address. Pin names appear beside page titles. The exporter uses the page title without adding the pin name. A file's count means the number of matching address and container pairs found there. **Only here** means no other loaded file contains that pair in this section.
4. If you have a copy representing the tabs you already have, select it under **Hide addresses already in**. The wrong choice can hide wanted links. **Undo exclusion** returns to all copies.
5. If you have several older copies, **Compare against** can focus on just one. Check the warning about matches in other copies. Exact links already present in a different container stay visible and are labeled. You can explicitly hide these when you only care about the address. Changing comparison options clears your checks.
6. Review each address. Check individual rows or the currently listed batch. Changing the search preserves checks. If all checked links are listed, **Save checked bookmarks** asks before creating an unencrypted HTML file.
7. When checked links are filtered out or beyond **Show more**, choose **Review before saving**. **Save listed only** includes just the checked rows in the current list. Alternatively, review the other checked addresses in groups of 50, uncheck any you want to omit, then confirm the final count. Omissions in this dialog apply to this export only. Cancel keeps the original checks.

## Limits and privacy

- The page reads the selected files in memory. It contains no upload, analytics, external library or application storage code. It does not automatically open the recovered addresses. An exported file can expose private titles, queries and links. Keep it private.
- **Clear** removes results and selections from the interface and discards pending read results. It cannot erase a saved file, clear browser or system history, or guarantee immediate removal from memory.
- Never send a profile, session file, export or personal screenshot with a bug report. Reproduce the problem with invented links. Recognized private flags are skipped. This is not a redaction tool.
- Only selected HTTP(S) entries and recognized pin destinations are included. Matching uses the exact address and numeric container. A changed query string can split one page into two, and identical addresses in one container can collapse. A pin and its current page can both appear.
- No restoration of login state, groups, containers, page contents, tab order, folders or navigation history. No link verification. Damaged or unfamiliar formats may be missed.
- Up to 12 files, 32 MiB each before and after decompression, 30,000 extracted records per file and 50,000 combined. These are input limits, not performance guarantees.

## What we tested

On December 16, 2026, an isolated Firefox 161.0.1 profile on macOS opened three fictional pages served on localhost. We captured a Firefox-written `recovery.jsonlz4`, replaced one page with a fourth and captured the updated file. The reader matched all three expected local URL and title pairs in each snapshot. Subtracting the newer snapshot returned exactly the one displaced local link.

We used the export code to write all three original local entries as `bookmarks.html` for a second fresh Firefox profile. After its startup import and shutdown, the bookmarks database contained all three expected URLs and titles, including punctuation, Unicode and the container prefix. The fourth URL was absent. The initial attempt to check the database while Firefox was running was inconclusive because the database was locked. A full rerun verified the results after shutdown.

This tested the reader and exporter with browser-written files and Firefox's startup import. It did not test a crash, Firefox's interactive file picker or import menu, a live Zen profile, or a browser-written embedded previous session. The 500-link example is synthetic. No personal browsing data was used.

## Reproduce the automated checks

The editable page is `index.html` with `codec.js`, `scan.js` and `ui.js`. The standalone version embeds those scripts and hashes its scripts and styles in its content security policy.

Run the following from this directory with Node and the `lz4` command available.

```sh
node build.cjs --check
node check.cjs
```

Run `node build.cjs` after editing the source. On macOS, the optional test below runs both pages in nonpersistent WebKit views at four widths. It captures bookmark output in memory.

```sh
osascript -l JavaScript webkit.jxa "$(node check.cjs --fixture)"
```

For an optional check of exact public JSON bytes, pass Mozilla’s [2025 fixture](https://github.com/mozilla-firefox/firefox/blob/3bc128efc2da54523e8c2a27e978436c2353882f/browser/components/sessionstore/test/unit/data/sessionstore_complete.json) or [2026 fixture](https://github.com/mozilla-firefox/firefox/blob/5b5214a6a77b899778b02d58b1ea8188ac00b6d1/browser/components/sessionstore/test/unit/data/sessionstore_complete.json) to `node public-check.cjs` on standard input. Neither contains an eligible open web link. The latter contains a web link in a closed tab.

The same command accepts the [SessionPeek example](https://github.com/Rezarys/sessionpeek/blob/144cb2fe4c79d13fbb565e525cb78590806fdee1/tests/fixtures/zen-sessions-2026-09-30-12.json) and each of the four compressed files in [mozsession-merge’s test profiles](https://github.com/khoipm06/mozsession-merge/tree/eaa79e4cfd57beed5da3ff516ab6e3ba332058ae/testdata). Each input is checked individually against its Git blob hash. These fixtures contain 12 selected web entries in total. The compressed inputs are checked byte-for-byte against the local LZ4 command. No third-party fixtures are bundled.

In a synthetic 480-tab partial restore, excluding known addresses left 30 candidates. Of those, 26 were wanted and four were intentionally closed. Four more wanted links were absent from every file. In a second scenario, old copies added 940 unwanted results. These checks establish behavior on the examples, not success rates for browser recovery.

In a three-copy test the first comparison showed 273 candidates. Choosing the intended earlier file and hiding links already present in another container left exactly the same 101 links as URL subtraction. Picking the wrong file lost one of the 101 and included 160 unrelated links. Selecting a file is a judgment call. The tool cannot tell which date is right.

A synthetic single-file test had 25 open addresses and 500 in an embedded previous session, with 20 in common. The earlier-only view contained all 480 expected pairs. None of our seven public fixtures tests this embedded-session case.

Released under the [MIT License](LICENSE). Codex wrote the code, examples and automated tests. No affiliation with Mozilla or Zen.
