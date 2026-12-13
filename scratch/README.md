# Fragment views: a scratch experiment

Not for merging. Each image below should show one coloured box, filling the image, with its label.
`views.svg` frames only sheet 1; sheets 2 and 3 are reached through named `<view>` elements.

1. Markdown form, no fragment: sheet 1 (pink), stretched to the column width.

   ![1](views.svg)

2. `<img>`, no fragment, `width="400"`: sheet 1 at 400 x 100.

   <img src="views.svg" width="400" alt="2">

3. `<img>`, `#sheet-2`, `width="200"`: sheet 2 (blue) at 200 x 200.

   <img src="views.svg#sheet-2" width="200" alt="3">

4. `<img>`, `#sheet-3`, `width="600"`: sheet 3 (green) at 600 x 80.

   <img src="views.svg#sheet-3" width="600" alt="4">

5. Markdown form, `#sheet-2`: sheet 2, stretched to the column width.

   ![5](views.svg#sheet-2)

6. `<img>`, `#svgView(viewBox(0,200,200,200))`, `width="200"`: sheet 2 at 200 x 200.

   <img src="views.svg#svgView(viewBox(0,200,200,200))" width="200" alt="6">

7. Control: `views-fixed.svg#sheet-2`, whose root has a fixed `width` and `height`: expected wrong.

   <img src="views-fixed.svg#sheet-2" alt="7">

8. Absolute raw URL, `#sheet-2`, `width="200"`, as an issue or PR comment would use.

   <img src="https://raw.githubusercontent.com/TypeScriptSystemVerilog/svg-sheet/scratch/fragment-views/scratch/views.svg#sheet-2" width="200" alt="8">

9. `<img>`, no fragment, `width="400" height="100"`: sheet 1 at 400 x 100.

   <img src="views.svg" width="400" height="100" alt="9">

10. `<img>`, `#sheet-2`, `width="200" height="200"`: sheet 2 at 200 x 200.

    <img src="views.svg#sheet-2" width="200" height="200" alt="10">

11. `<img>`, `#sheet-3`, `width="600" height="80"`: sheet 3 at 600 x 80.

    <img src="views.svg#sheet-3" width="600" height="80" alt="11">

12. `<img>`, `?s=1`, no fragment, `width="400"`: sheet 1 at 400 x 100, from its own URL.

    <img src="views.svg?s=1" width="400" alt="12">

13. `<img>`, `?s=2#sheet-2`, `width="200"`: sheet 2 at 200 x 200, from its own URL.

    <img src="views.svg?s=2#sheet-2" width="200" alt="13">

14. `<img>`, `?s=3#sheet-3`, `width="600"`: sheet 3 at 600 x 80, from its own URL.

    <img src="views.svg?s=3#sheet-3" width="600" alt="14">

## One common frame for every view

`frame.svg` gives every sheet the same 600 x 200 frame, and its root keeps a fixed `width` and
`height`. Each embed below should be 600 x 200, with its sheet at the top left and blank space
around it.

15. Markdown form, no fragment: sheet 1.

    ![15](frame.svg)

16. Markdown form, `#sheet-2`: sheet 2.

    ![16](frame.svg#sheet-2)

17. Markdown form, `#sheet-3`: sheet 3.

    ![17](frame.svg#sheet-3)

18. Markdown form, `#sheet-1`: sheet 1, named rather than plain.

    ![18](frame.svg#sheet-1)

19. Markdown form, `#sheet-1` again, after the others: sheet 1.

    ![19](frame.svg#sheet-1)

## Pages of one sheet, stacked

[pages.md](pages.md) embeds one sheet of three pages as a stack of `<img align="left">` tags.
