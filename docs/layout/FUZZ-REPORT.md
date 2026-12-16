# Layout fuzz report

`yarn layout:fuzz --seed 1 --pages 100 --max-blocks 1000` on Apple M4 Max, Node v26.0.0.
Each page is solved, checked by `@layout-synth/layout-verify` at every width, then edited (edit blocks carry
`beside` and `span` hints 30% of the time): three edits each followed by their undo (insert and delete, or on
a full page delete and re-insert, and an update and its restore), each compared byte for byte with the
original layout; a move and a splice, compared with a full solve, then the splice undone (compared with the
moved layout) and the move undone (compared with the original); and one update compared with a full solve.

| | |
|---|---|
| Pages | 100 |
| Blocks | 65541 in all; 8 to 1000 per page; 31 pages with 950 or more, 14 with exactly 1000 |
| Kinds | 6368 headings, 21620 images, 13408 composites; 29 pages without headings |
| Heuristics | augmented-fourth, golden, major-third, minor-third, perfect-fifth, perfect-fourth |
| Densities | normal, roomy, tight; 18 heuristic x density pairs; 31 pages with spacing offsets; 46 pages with fonts (SPEC 2.7) |
| Widths checked | 2241 per page (320 to 2560 px, every integer, with the device table's image cap), 224100 in all |
| Row instances | 540711 in all; largest layout 2.88 MB |
| Edits | 1100 in all: 200 inserts, 200 deletes, 300 updates, 200 moves, 200 splices (undos included; a move counts once) |
| **Violations** | **0** |
| **Edit-and-undo identity failures** | **0** of 500 |
| **Edits unequal to a full solve** | **0** of 200 |
| Run time | 1615.33 s |

## Violations by kind

None.

## Failed edits

None.

## Timings

| | Count | Median | p95 | Max |
|---|---|---|---|---|
| Full solve | 100 | 4.32 s | 11.09 s | 13.36 s |
| Verify (2,241 widths) | 100 | 539.1 ms | 1.16 s | 1.49 s |
| Single edit | 1100 | 41.7 ms | 131.0 ms | 604.2 ms |

## Pages

| Page | Blocks | Headings | Images | Composites | Heuristic | Density | Instances | KB | Solve | Verify | Edit (median) | Failures |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1000 | 309 | 589 | 102 | golden | tight (margin 2, gutter 2, rowGap 2, sectionGap 2); display inter | 8782 | 1639 | 9.14 s | 1.07 s | 50.6 ms | 0 |
| 1 | 11 | 0 | 8 | 1 | golden | normal | 72 | 15 | 95.1 ms | 8.7 ms | 54.0 ms | 0 |
| 2 | 213 | 13 | 4 | 21 | golden | roomy; body dm-sans | 1429 | 270 | 853.5 ms | 135.8 ms | 31.3 ms | 0 |
| 3 | 331 | 0 | 14 | 170 | minor-third | tight | 2574 | 434 | 1.57 s | 206.4 ms | 27.2 ms | 0 |
| 4 | 998 | 299 | 250 | 0 | minor-third | normal; display lora, body inter | 5689 | 1181 | 3.34 s | 579.5 ms | 37.6 ms | 0 |
| 5 | 511 | 53 | 197 | 261 | minor-third | roomy (margin 1, gutter -1, rowGap -1, sectionGap 2) | 3524 | 766 | 3.20 s | 279.2 ms | 46.4 ms | 0 |
| 6 | 871 | 61 | 514 | 296 | major-third | tight; display fraunces | 9873 | 2086 | 7.54 s | 517.7 ms | 73.5 ms | 0 |
| 7 | 792 | 0 | 486 | 183 | major-third | normal (margin 2, gutter 1, sectionGap -1) | 7524 | 1645 | 6.38 s | 488.0 ms | 61.0 ms | 0 |
| 8 | 1000 | 0 | 587 | 262 | major-third | roomy (rowGap -1); display fraunces, body inter | 13502 | 2878 | 10.44 s | 617.2 ms | 62.4 ms | 0 |
| 9 | 69 | 0 | 26 | 0 | perfect-fourth | tight (margin 1, gutter -1, rowGap -2, sectionGap 1) | 510 | 112 | 321.4 ms | 41.4 ms | 25.6 ms | 0 |
| 10 | 152 | 11 | 8 | 0 | perfect-fourth | normal | 636 | 130 | 204.8 ms | 88.0 ms | 5.3 ms | 0 |
| 11 | 530 | 0 | 308 | 53 | perfect-fourth | roomy | 5194 | 1096 | 4.32 s | 343.6 ms | 55.2 ms | 0 |
| 12 | 952 | 0 | 48 | 247 | augmented-fourth | tight; body fraunces | 4825 | 892 | 3.22 s | 594.4 ms | 24.7 ms | 0 |
| 13 | 891 | 61 | 222 | 231 | augmented-fourth | normal | 6338 | 1217 | 5.21 s | 560.1 ms | 28.6 ms | 0 |
| 14 | 388 | 34 | 21 | 0 | augmented-fourth | roomy; display lora, body dm-serif-display | 2652 | 497 | 2.07 s | 255.8 ms | 37.9 ms | 0 |
| 15 | 14 | 0 | 6 | 0 | perfect-fifth | tight; display lora, body dm-sans | 102 | 19 | 90.3 ms | 7.5 ms | 56.5 ms | 0 |
| 16 | 1000 | 298 | 50 | 485 | perfect-fifth | normal | 4623 | 751 | 2.13 s | 556.6 ms | 19.7 ms | 0 |
| 17 | 964 | 0 | 53 | 0 | perfect-fifth | roomy (gutter 1, sectionGap -1) | 6070 | 1258 | 6.38 s | 605.2 ms | 53.1 ms | 0 |
| 18 | 272 | 1 | 13 | 68 | golden | tight (margin 2, gutter 2, rowGap 1); display space-grotesk, body inter | 2180 | 403 | 2.06 s | 296.7 ms | 47.0 ms | 0 |
| 19 | 439 | 141 | 24 | 95 | golden | normal | 2007 | 357 | 1.56 s | 302.6 ms | 25.7 ms | 0 |
| 20 | 998 | 9 | 47 | 87 | golden | roomy | 4500 | 942 | 5.13 s | 918.8 ms | 24.7 ms | 0 |
| 21 | 491 | 36 | 120 | 52 | minor-third | tight; display inter, body inter | 4641 | 884 | 7.15 s | 747.4 ms | 47.7 ms | 0 |
| 22 | 138 | 0 | 41 | 35 | minor-third | normal; display dm-sans, body inter | 963 | 201 | 1.27 s | 148.1 ms | 67.5 ms | 0 |
| 23 | 947 | 100 | 248 | 0 | minor-third | roomy | 9157 | 1789 | 10.02 s | 1.07 s | 49.7 ms | 0 |
| 24 | 1000 | 313 | 222 | 0 | major-third | tight (gutter 1, sectionGap -2); display dm-serif-display, body fraunces | 6565 | 1268 | 7.32 s | 1.04 s | 26.8 ms | 0 |
| 25 | 508 | 163 | 296 | 49 | major-third | normal; display fraunces, body space-grotesk | 4014 | 859 | 4.07 s | 455.7 ms | 63.2 ms | 0 |
| 26 | 621 | 195 | 35 | 166 | major-third | roomy (margin 1, rowGap 1, sectionGap -2) | 2684 | 501 | 2.53 s | 531.5 ms | 18.4 ms | 0 |
| 27 | 908 | 0 | 220 | 93 | perfect-fourth | tight | 7038 | 1391 | 7.14 s | 1.14 s | 63.3 ms | 0 |
| 28 | 963 | 80 | 387 | 496 | perfect-fourth | normal | 7335 | 1471 | 8.82 s | 804.3 ms | 75.5 ms | 0 |
| 29 | 457 | 0 | 177 | 0 | perfect-fourth | roomy (gutter -1, rowGap -1, sectionGap -1) | 5076 | 1026 | 3.20 s | 335.0 ms | 42.9 ms | 0 |
| 30 | 115 | 0 | 6 | 61 | augmented-fourth | tight; body dm-sans | 584 | 102 | 425.5 ms | 74.5 ms | 26.5 ms | 0 |
| 31 | 333 | 22 | 79 | 39 | augmented-fourth | normal (margin -1, gutter 2, rowGap 1, sectionGap 1); display space-grotesk, body space-grotesk | 2530 | 464 | 2.00 s | 270.9 ms | 59.8 ms | 0 |
| 32 | 1000 | 41 | 47 | 92 | augmented-fourth | roomy | 6455 | 1215 | 8.58 s | 974.4 ms | 63.6 ms | 0 |
| 33 | 193 | 21 | 9 | 0 | perfect-fifth | tight | 1098 | 219 | 909.3 ms | 185.1 ms | 28.6 ms | 0 |
| 34 | 844 | 0 | 220 | 69 | perfect-fifth | normal; display dm-serif-display, body dm-sans | 7139 | 1324 | 9.17 s | 952.0 ms | 73.9 ms | 0 |
| 35 | 267 | 3 | 109 | 0 | perfect-fifth | roomy; display space-grotesk, body inter | 1961 | 405 | 2.62 s | 242.0 ms | 71.6 ms | 0 |
| 36 | 976 | 51 | 387 | 221 | golden | tight | 11578 | 1996 | 10.06 s | 1.09 s | 65.3 ms | 0 |
| 37 | 992 | 50 | 588 | 354 | golden | normal (rowGap -2, sectionGap 1) | 11970 | 2079 | 10.01 s | 1.20 s | 102.6 ms | 0 |
| 38 | 987 | 95 | 416 | 90 | golden | roomy | 8217 | 1595 | 8.58 s | 678.4 ms | 32.5 ms | 0 |
| 39 | 602 | 29 | 347 | 66 | minor-third | tight (gutter 2, rowGap 1) | 9657 | 1761 | 5.53 s | 732.8 ms | 97.0 ms | 0 |
| 40 | 1000 | 0 | 614 | 233 | minor-third | normal | 12122 | 2428 | 11.09 s | 752.9 ms | 73.4 ms | 0 |
| 41 | 861 | 70 | 348 | 85 | minor-third | roomy (margin -2, gutter -2, sectionGap 1); display lora, body dm-serif-display | 7045 | 1535 | 7.44 s | 960.1 ms | 72.9 ms | 0 |
| 42 | 472 | 0 | 110 | 249 | major-third | tight | 5090 | 1014 | 4.12 s | 607.8 ms | 145.4 ms | 0 |
| 43 | 990 | 0 | 38 | 86 | major-third | normal; display space-grotesk, body inter | 4852 | 972 | 5.52 s | 1.11 s | 62.0 ms | 0 |
| 44 | 999 | 0 | 421 | 242 | major-third | roomy | 7400 | 1591 | 12.86 s | 849.2 ms | 77.9 ms | 0 |
| 45 | 856 | 242 | 345 | 232 | perfect-fourth | tight (sectionGap -2) | 6442 | 1251 | 4.54 s | 649.9 ms | 27.6 ms | 0 |
| 46 | 285 | 3 | 18 | 72 | perfect-fourth | normal; display fraunces | 1456 | 262 | 799.7 ms | 284.9 ms | 21.0 ms | 0 |
| 47 | 942 | 270 | 571 | 101 | perfect-fourth | roomy; body lora | 5836 | 1418 | 4.34 s | 518.7 ms | 26.6 ms | 0 |
| 48 | 1000 | 98 | 37 | 0 | augmented-fourth | tight (margin 2, gutter 1, sectionGap -1); display space-grotesk, body inter | 3768 | 738 | 1.29 s | 547.4 ms | 11.5 ms | 0 |
| 49 | 584 | 54 | 343 | 144 | augmented-fourth | normal; display fraunces, body space-grotesk | 6030 | 1073 | 4.07 s | 352.1 ms | 46.4 ms | 0 |
| 50 | 175 | 49 | 39 | 51 | augmented-fourth | roomy | 957 | 171 | 837.0 ms | 154.8 ms | 16.0 ms | 0 |
| 51 | 152 | 0 | 13 | 68 | perfect-fifth | tight (gutter 2, rowGap -1, sectionGap 2); body inter | 1075 | 194 | 856.4 ms | 123.1 ms | 36.0 ms | 0 |
| 52 | 1000 | 108 | 263 | 478 | perfect-fifth | normal | 5615 | 1019 | 8.31 s | 1.49 s | 69.2 ms | 0 |
| 53 | 811 | 0 | 500 | 55 | perfect-fifth | roomy; body space-grotesk | 11539 | 2055 | 12.33 s | 891.5 ms | 101.1 ms | 0 |
| 54 | 625 | 62 | 371 | 0 | golden | tight | 10115 | 1731 | 7.10 s | 666.7 ms | 79.8 ms | 0 |
| 55 | 888 | 260 | 49 | 0 | golden | normal (margin 1, gutter 1, rowGap -2, sectionGap -2) | 3280 | 651 | 1.10 s | 488.2 ms | 13.5 ms | 0 |
| 56 | 1000 | 0 | 240 | 263 | golden | roomy | 9492 | 1693 | 7.66 s | 697.7 ms | 73.0 ms | 0 |
| 57 | 973 | 326 | 53 | 107 | minor-third | tight (margin 2, gutter -1, sectionGap -2); display lora | 4136 | 767 | 3.22 s | 1.25 s | 28.7 ms | 0 |
| 58 | 628 | 62 | 35 | 159 | minor-third | normal; body inter | 4323 | 813 | 3.40 s | 399.3 ms | 33.1 ms | 0 |
| 59 | 644 | 7 | 24 | 156 | minor-third | roomy; display dm-serif-display, body lora | 3080 | 563 | 2.53 s | 625.4 ms | 24.7 ms | 0 |
| 60 | 987 | 12 | 387 | 252 | major-third | tight; display dm-sans, body lora | 7933 | 1624 | 6.62 s | 893.4 ms | 26.3 ms | 0 |
| 61 | 232 | 0 | 11 | 0 | major-third | normal | 1733 | 324 | 1.13 s | 154.0 ms | 43.6 ms | 0 |
| 62 | 449 | 21 | 26 | 218 | major-third | roomy; display dm-serif-display | 2540 | 462 | 2.19 s | 261.1 ms | 22.3 ms | 0 |
| 63 | 884 | 0 | 235 | 195 | perfect-fourth | tight; display inter, body space-grotesk | 7423 | 1409 | 6.45 s | 580.5 ms | 32.5 ms | 0 |
| 64 | 1000 | 289 | 614 | 97 | perfect-fourth | normal; display fraunces, body fraunces | 8552 | 1892 | 6.14 s | 541.0 ms | 26.8 ms | 0 |
| 65 | 201 | 3 | 79 | 0 | perfect-fourth | roomy | 1520 | 324 | 2.07 s | 229.0 ms | 64.6 ms | 0 |
| 66 | 827 | 7 | 312 | 435 | augmented-fourth | tight (margin 2, gutter 2, rowGap 2, sectionGap 2) | 7360 | 1272 | 7.37 s | 628.9 ms | 46.2 ms | 0 |
| 67 | 257 | 67 | 87 | 0 | augmented-fourth | normal | 2111 | 400 | 1.78 s | 171.1 ms | 25.4 ms | 0 |
| 68 | 977 | 45 | 402 | 487 | augmented-fourth | roomy; display dm-serif-display, body space-grotesk | 9679 | 1667 | 8.43 s | 928.7 ms | 66.6 ms | 0 |
| 69 | 698 | 9 | 273 | 361 | perfect-fifth | tight | 6695 | 1151 | 5.25 s | 459.5 ms | 51.5 ms | 0 |
| 70 | 704 | 225 | 275 | 0 | perfect-fifth | normal | 6427 | 1147 | 2.49 s | 443.2 ms | 18.9 ms | 0 |
| 71 | 897 | 287 | 344 | 0 | perfect-fifth | roomy; display fraunces | 6958 | 1384 | 4.53 s | 565.9 ms | 27.2 ms | 0 |
| 72 | 1000 | 57 | 245 | 103 | golden | tight (margin 1, rowGap 1, sectionGap -1); body fraunces | 8887 | 1677 | 4.31 s | 672.9 ms | 24.3 ms | 0 |
| 73 | 805 | 86 | 47 | 0 | golden | normal | 5158 | 994 | 4.32 s | 539.1 ms | 45.9 ms | 0 |
| 74 | 917 | 0 | 253 | 429 | golden | roomy | 7762 | 1369 | 6.98 s | 1.31 s | 68.7 ms | 0 |
| 75 | 668 | 8 | 427 | 147 | minor-third | tight | 9830 | 1786 | 5.70 s | 425.0 ms | 52.9 ms | 0 |
| 76 | 979 | 7 | 600 | 372 | minor-third | normal (margin -1, gutter 1, rowGap -2, sectionGap -2); display space-grotesk, body fraunces | 9299 | 1903 | 10.56 s | 672.5 ms | 50.8 ms | 0 |
| 77 | 489 | 136 | 203 | 51 | minor-third | roomy | 6128 | 1094 | 2.68 s | 369.6 ms | 30.0 ms | 0 |
| 78 | 223 | 0 | 97 | 54 | major-third | tight; display inter, body dm-sans | 2220 | 422 | 1.70 s | 186.8 ms | 53.4 ms | 0 |
| 79 | 335 | 20 | 182 | 133 | major-third | normal (margin 2, gutter 2, rowGap 2, sectionGap 1) | 3157 | 657 | 2.53 s | 232.6 ms | 43.4 ms | 0 |
| 80 | 1000 | 51 | 584 | 365 | major-third | roomy | 7819 | 1714 | 9.47 s | 850.2 ms | 42.3 ms | 0 |
| 81 | 579 | 0 | 33 | 137 | perfect-fourth | tight | 2872 | 554 | 2.33 s | 350.4 ms | 17.0 ms | 0 |
| 82 | 904 | 250 | 557 | 97 | perfect-fourth | normal (margin -1, gutter 1, rowGap 1, sectionGap -2) | 8137 | 1699 | 5.04 s | 480.4 ms | 37.9 ms | 0 |
| 83 | 936 | 293 | 236 | 0 | perfect-fourth | roomy (margin -2, gutter -1, rowGap -2, sectionGap 2); display lora, body dm-serif-display | 5883 | 1229 | 3.79 s | 525.7 ms | 25.5 ms | 0 |
| 84 | 994 | 7 | 261 | 0 | augmented-fourth | tight (margin 2, sectionGap 2) | 9040 | 1689 | 8.68 s | 707.2 ms | 60.1 ms | 0 |
| 85 | 211 | 80 | 32 | 21 | augmented-fourth | normal; display space-grotesk, body space-grotesk | 1013 | 188 | 687.7 ms | 167.5 ms | 12.0 ms | 0 |
| 86 | 8 | 0 | 4 | 2 | augmented-fourth | roomy; display lora, body fraunces | 104 | 17 | 62.1 ms | 8.0 ms | 21.5 ms | 0 |
| 87 | 985 | 0 | 613 | 226 | perfect-fifth | tight (margin 2, rowGap -1) | 8666 | 1663 | 13.36 s | 725.8 ms | 83.9 ms | 0 |
| 88 | 1000 | 105 | 572 | 104 | perfect-fifth | normal | 10172 | 2082 | 9.57 s | 603.9 ms | 54.8 ms | 0 |
| 89 | 786 | 38 | 461 | 203 | perfect-fifth | roomy (gutter 1, sectionGap 1) | 8103 | 1526 | 7.41 s | 489.3 ms | 98.7 ms | 0 |
| 90 | 315 | 11 | 130 | 154 | golden | tight | 2491 | 458 | 4.61 s | 348.7 ms | 98.9 ms | 0 |
| 91 | 946 | 6 | 379 | 469 | golden | normal; display dm-serif-display | 11103 | 1894 | 8.71 s | 909.1 ms | 91.4 ms | 0 |
| 92 | 986 | 110 | 219 | 498 | golden | roomy; display inter, body inter | 7841 | 1432 | 7.75 s | 830.2 ms | 79.0 ms | 0 |
| 93 | 304 | 19 | 13 | 31 | minor-third | tight; display lora, body space-grotesk | 1320 | 256 | 960.3 ms | 297.4 ms | 23.4 ms | 0 |
| 94 | 289 | 2 | 73 | 0 | minor-third | normal | 2585 | 532 | 1.99 s | 318.8 ms | 12.1 ms | 0 |
| 95 | 278 | 2 | 13 | 25 | minor-third | roomy; display dm-sans, body dm-serif-display | 1498 | 310 | 748.0 ms | 215.1 ms | 25.1 ms | 0 |
| 96 | 1000 | 8 | 405 | 502 | major-third | tight (gutter 1, rowGap 1) | 8785 | 1829 | 11.44 s | 1.16 s | 82.0 ms | 0 |
| 97 | 752 | 4 | 40 | 0 | major-third | normal (margin 2, gutter -2, rowGap 2) | 6179 | 1196 | 8.57 s | 1.00 s | 53.3 ms | 0 |
| 98 | 20 | 0 | 11 | 0 | major-third | roomy (margin 1, gutter 2, rowGap -2); display lora, body space-grotesk | 69 | 21 | 148.7 ms | 10.7 ms | 49.3 ms | 0 |
| 99 | 96 | 3 | 24 | 14 | perfect-fourth | tight; display dm-serif-display, body dm-serif-display | 738 | 140 | 491.1 ms | 66.5 ms | 25.0 ms | 0 |
