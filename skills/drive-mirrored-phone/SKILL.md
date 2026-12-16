---
name: drive-mirrored-phone
description: How to control an iPhone or iPad mirrored in the Screen Mirror app with the screenmirror MCP tools — getting started, aiming the relative pointer, tapping, dragging, scrolling, typing, launching apps, system buttons, and what each error means. Use whenever you operate a mirrored device with list_mirrors, screenshot, play, type_text, press_keys or release.
---

# Driving a mirrored phone

## Start

1. `list_mirrors`. Use a device whose `window_id` is not 0 and whose `control` is true. With one such device you can omit `mirror` everywhere; with several, pass its name or window id.
2. `screenshot` to see the screen.
3. Act, then `screenshot` again. Every other tool only reports what it SENT. Never assume an effect you have not seen.

`control: false` means Screen Mirror has no control link to the device: ask the user to connect control in Screen Mirror.

**Never type a passcode or password.** If a screenshot shows a passcode, password or Face ID prompt, stop sending input and ask the user to enter it themselves, on the phone or with the Mac keyboard in the Screen Mirror window. Don't ask them to tell it to you. A phone may lock while you work, and its passcode field then catches whatever you type, with wrong entries counting toward lockout. So screenshot before typing after any pause; if you find stray digits in the field, delete them and ask.

**Ask before anything that can't be undone.** Before you tap Buy, Pay, Send, Post, Delete, or confirm a subscription or a settings change the user didn't ask for, stop and ask the user in chat. Do that even when it seems to be the next step of the task.

**Don't read the time off a screenshot.** While a device is mirrored, its status bar shows 9:41, and an iPad's shows the date "Tue Jan 9". The lock screen showed the same. That is Apple's demo time, from the minute the first iPhone was unveiled on 9 January 2007, and it doesn't change. If the task needs the time or date, use the computer's clock, or open the device's Clock app.

## Keyboard first

With a hardware keyboard attached (which is what Screen Mirror presents), iOS takes keyboard shortcuts, and they need no aiming:

| Do | Call |
|---|---|
| Home screen | `press_keys ["cmd+h"]` |
| Open an app | `press_keys ["cmd+space"]`, `type_text "Notes"`, `press_keys ["return"]` |
| Type into the focused field | `type_text "..."` (US layout; `\n` is Return) |
| Delete | `press_keys ["delete"], repeat: n` |

Prefer this over the pointer whenever it can do the job.

## The pointer

The pointer appears only with **AssistiveTouch on** (Settings > Accessibility > Touch > AssistiveTouch). You cannot check or change it; if a move never shows a pointer, ask the user.

**The pointer does not move deterministically.** Movement is relative and the device applies its own acceleration and tracking speed, so the same `dx dy` lands in different places from one move to the next. Nothing the server returns says where the pointer is. It is your job to find out, with your own eyes on a screenshot, every time it matters.

Measured on real phones, one unit travelled:
- about 1.1 px with no button held, but 0.85 px while drawing a straight line and 0.77 px on curves (iPhone X, same step size);
- more per unit in bigger reports: pressed, roughly 0.55 pt in 5-unit steps, 0.77 in 10-unit steps and 1.45 in 40-unit steps (one iPhone X, one session);
- different amounts again at other times, on other devices, and after the user changes tracking speed;
- nothing at all at a screen edge, while still reporting success.

These are rough sizes for a first guess, never a prediction of where the pointer will land.

So:
1. Screenshot; find the pointer and the target.
2. Move toward the target at a guess: `play "mouse up 120 -40"`.
3. Screenshot **immediately**. iOS hides an idle pointer after about 4–5 seconds, so a late screenshot shows nothing and tells you nothing.
4. Correct, and repeat until the screenshot shows the pointer **on** the target. Two or three passes is normal.
5. Only then press (tap, or start a drag or stroke).

A ratio you measured is only a guess for the next move, never a substitute for looking: don't carry it to a different kind of move (drag vs free, small steps vs large), and don't chain several moves and presses on dead reckoning. In a drawing, a long pen-up trip between strokes landed 15–20 px off; screenshot before any stroke that has to join exactly.

- **Find a lost pointer**: `play "mouse up -3000 -3000"` pins it in the top-left corner, the one place reachable without seeing it. Starting each approach from a corner pin cuts accumulated error, but the moves after it still land differently: screenshot before you press.
- **At an edge, moves do nothing** and still report success. If a screenshot shows no movement, suspect the edge.
- **Recognise the pointer by moving it.** It looks different on different devices (a blue arrow, a grey circle). Something that does not move when you move is not the pointer. Diffing screenshots fails in anything animated; move it a long way and look for the shape that moved by that much.

## Step scripts (`play`)

Each line is the full state of one report; presses and releases come from the change between lines.

```
mouse <buttons> <dx> <dy> [scroll <n>] [hscroll <n>]   # buttons: up, left, right, middle, left+right
keys <modifiers and key codes> | keys none            # Mac virtual key codes, up to 6
system <names> | system none                          # back menu home globe search previous playpause next
                                                      # mute volumedown volumeup power brightnessdown brightnessup
wait <ms>
release
# comment
```

Recipes, sent at the current pointer position:

```
# tap
mouse left 0 0
mouse up 0 0

# long press
mouse left 0 0
wait 800
mouse up 0 0

# scroll: negative moves toward the top of a list, positive toward the bottom.
# One small report may do nothing from rest; send several.
mouse up 0 0 scroll -10
mouse up 0 0 scroll -10
mouse up 0 0 scroll -10
# On a canvas (Freeform), scroll and hscroll pan the view, with some momentum.
# A right click is a secondary click: it opens a context menu, not a pan.

# Home button / volume
system home
system none
system volumeup
system none
```

### Drag (move an object, a slider, a selection)

Aim at the object first (screenshot until the pointer is on it). Press in a report of its own, move in small steps, and screenshot before releasing when the drop point matters: the pointer keeps the button down between `play` calls, so you can check and correct mid-drag.

```
# play 1: grab and carry most of the way
mouse left 0 0
wait 10
mouse left 10 0      # repeat; small steps are easier to correct than big ones
wait 16
...
# screenshot, then play 2: correct and drop
mouse left 4 0
mouse up 0 0
```

- **A press without movement, then the moves.** Pressing in the same report as the first move lost that move (86 pt instead of 94).
- **The distance is a guess like any other move.** Don't count units to reach a drop point; look.
- **Don't hold before moving unless the target needs a long press.** Up to 500 ms changed nothing, but after 800 ms Freeform treated it as a long press and let go of the note after about 20 pt, while the pointer carried on.
- **No wait is needed before the release** to place an object: it doesn't fling. Dragging scrollable content is different: there, a `wait` before releasing stops the content flinging on with momentum.
- **Keep clear of the screen edges.** At an edge the pointer pins while the drag goes on: a note dragged to the top edge was carried off-screen as Freeform scrolled the board.

### Swipe (Home gesture, Home screen pages, dismissing)

What worked reliably on an iPhone X: a 1-unit move **in the same report as the press**, then speeding up. A swipe is judged by what it does (the page turns, the app closes), so screenshot to confirm it:

```
mouse left -1 0
wait 12
mouse left -1 0      # then -2 -2 -4 -6 -10 -16 -30 -50, each followed by wait 12
...
mouse up 0 0
```

- **Home without the keyboard**: pin to the bottom edge (`mouse up 0 3000`, `wait 150`), then the same ramp upward (`mouse left 0 -1`, …). On an iPhone X it went Home 15 out of 15 times. Sent there, a press in a report of its own failed every time, and so did a first move of 30. On an iPhone 14 Pro Max, plain large moves also worked.
- **Home screen pages**: the ramp turned the page 50 times out of 50, in both directions, starting on empty space or on top of an icon. Starting on an icon never opened the app. Large equal moves (-60 three times) failed whenever the swipe headed toward a nearby edge: the pointer pins after one report, the touch stops moving, and iOS sees no swipe. `hscroll` does nothing on the Home screen.
- To go Home, prefer `press_keys ["cmd+h"]` or `system home`. Don't open the AssistiveTouch menu to do it.

## Errors

| Error | Do |
|---|---|
| 1001 another play is running | wait, or `release` to stop it |
| 1002 the user has control | ask the user to let go, then retry |
| 1003 control not connected | ask the user to connect control in Screen Mirror |
| 1004 not mirrored | `list_mirrors` again |
| 1005 bad step | fix the named line; nothing was sent |
| 1006 no frame yet | wait a moment, retry `screenshot` |
| -600 Screen Mirror not running | ask the user to open it and mirror the device |
| -1743 not allowed | ask the user to allow it in System Settings > Privacy & Security > Automation |

If keystrokes start acting like shortcuts, or taps stop working, something may be held down: call `release`.
