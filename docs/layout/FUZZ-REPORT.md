# Layout fuzz report

`yarn layout:fuzz --seed 1 --pages 100 --max-blocks 1000` on Apple M4 Max, Node v26.0.0.
Each page is solved, checked by `@layout-synth/layout-verify` at every width, then edited (edit blocks carry
`beside` and `span` hints 30% of the time): three edits each followed by their undo (insert and delete, or on
a full page delete and re-insert, and an update and its restore), each compared byte for byte with the
original layout; a move and a splice, compared with a full solve, then the splice undone (compared with the
moved layout) and the move undone (compared with the original); and one update compared with a full solve.
Each form with conditions is then laid out in each of its visibility states as an update, the page checked
again at every width, and the form restored, compared byte for byte with the original layout.

| | |
|---|---|
| Pages | 100 |
| Blocks | 65541 in all; 8 to 1000 per page; 31 pages with 950 or more, 14 with exactly 1000 |
| Kinds | 6244 headings, 21723 images, 13491 composites; 27 pages without headings |
| Heuristics | augmented-fourth, golden, major-third, minor-third, perfect-fifth, perfect-fourth |
| Densities | normal, roomy, tight; 18 heuristic x density pairs; 31 pages with spacing offsets; 46 pages with fonts (SPEC 2.7) |
| Widths checked | 2241 per page (320 to 2560 px, every integer, with the device table's image cap), 224100 in all |
| Row instances | 524579 in all; largest layout 2.80 MB |
| Edits | 4626 in all: 200 inserts, 200 deletes, 3826 updates, 200 moves, 200 splices (undos included; a move counts once) |
| Form states | 2983 beyond all shown, each form's states with the page's other forms all shown (SPEC 2.5, Forms); 18 pages with a form past the state bound |
| **Violations** | **0** |
| **Edit-and-undo identity failures** | **0** of 1043 |
| **Edits unequal to a full solve** | **0** of 200 |
| Run time | 5496.91 s |

## Violations by kind

None.

## Failed edits

None.

## Timings

| | Count | Median | p95 | Max |
|---|---|---|---|---|
| Full solve | 100 | 5.64 s | 14.96 s | 22.81 s |
| Verify (2,241 widths) | 100 | 672.3 ms | 1.42 s | 1.94 s |
| Single edit | 4626 | 60.7 ms | 148.1 ms | 22.98 s |

## Pages

| Page | Blocks | Headings | Images | Composites | Heuristic | Density | Instances | KB | Solve | Verify | Edit (median) | Failures |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1000 | 311 | 591 | 98 | golden | tight (margin 2, gutter 2, rowGap 2, sectionGap 2); display inter | 8354 | 1529 | 5.93 s | 871.5 ms | 69.4 ms | 0 |
| 1 | 11 | 0 | 1 | 8 | golden | normal | 143 | 27 | 119.4 ms | 10.2 ms | 45.9 ms | 0 |
| 2 | 213 | 13 | 6 | 20 | golden | roomy; body dm-sans | 1047 | 206 | 780.9 ms | 206.6 ms | 33.7 ms | 0 |
| 3 | 331 | 0 | 19 | 163 | minor-third | tight | 2426 | 422 | 3.65 s | 437.4 ms | 48.4 ms | 0 |
| 4 | 998 | 276 | 277 | 0 | minor-third | normal; display lora, body inter | 5624 | 1207 | 5.14 s | 1.17 s | 37.7 ms | 0 |
| 5 | 511 | 45 | 209 | 257 | minor-third | roomy (margin 1, gutter -1, rowGap -1, sectionGap 2) | 3481 | 777 | 5.13 s | 441.6 ms | 77.9 ms | 0 |
| 6 | 871 | 51 | 531 | 289 | major-third | tight; display fraunces | 9742 | 2074 | 16.15 s | 1.01 s | 125.6 ms | 0 |
| 7 | 792 | 0 | 466 | 211 | major-third | normal (margin 2, gutter 1, sectionGap -1) | 9391 | 1837 | 13.91 s | 1.53 s | 72.1 ms | 0 |
| 8 | 1000 | 0 | 623 | 235 | major-third | roomy (rowGap -1); display fraunces, body inter | 12869 | 2804 | 22.81 s | 1.94 s | 100.8 ms | 0 |
| 9 | 69 | 0 | 30 | 0 | perfect-fourth | tight (margin 1, gutter -1, rowGap -2, sectionGap 1) | 519 | 107 | 647.4 ms | 88.8 ms | 53.8 ms | 0 |
| 10 | 152 | 20 | 7 | 0 | perfect-fourth | normal | 498 | 106 | 401.4 ms | 150.4 ms | 21.9 ms | 0 |
| 11 | 530 | 0 | 306 | 69 | perfect-fourth | roomy | 4920 | 1049 | 8.84 s | 750.0 ms | 109.9 ms | 0 |
| 12 | 952 | 0 | 47 | 245 | augmented-fourth | tight; body fraunces | 4278 | 812 | 3.66 s | 996.2 ms | 37.3 ms | 0 |
| 13 | 891 | 47 | 215 | 226 | augmented-fourth | normal | 7046 | 1375 | 12.45 s | 1.46 s | 64.9 ms | 0 |
| 14 | 388 | 31 | 16 | 0 | augmented-fourth | roomy; display lora, body dm-serif-display | 2437 | 463 | 3.62 s | 366.6 ms | 70.3 ms | 0 |
| 15 | 14 | 0 | 6 | 0 | perfect-fifth | tight; display lora, body dm-sans | 182 | 34 | 189.9 ms | 13.8 ms | 76.7 ms | 0 |
| 16 | 1000 | 284 | 53 | 501 | perfect-fifth | normal | 4664 | 778 | 3.82 s | 857.2 ms | 44.5 ms | 0 |
| 17 | 964 | 0 | 49 | 0 | perfect-fifth | roomy (gutter 1, sectionGap -1) | 6604 | 1352 | 9.84 s | 1.13 s | 95.9 ms | 0 |
| 18 | 272 | 2 | 11 | 76 | golden | tight (margin 2, gutter 2, rowGap 1); display space-grotesk, body inter | 1998 | 362 | 3.18 s | 271.8 ms | 50.3 ms | 0 |
| 19 | 439 | 127 | 25 | 123 | golden | normal | 2032 | 372 | 2.05 s | 312.3 ms | 46.2 ms | 0 |
| 20 | 998 | 15 | 35 | 78 | golden | roomy | 4444 | 932 | 5.58 s | 1.12 s | 49.5 ms | 0 |
| 21 | 491 | 28 | 114 | 53 | minor-third | tight; display inter, body inter | 4527 | 863 | 4.93 s | 425.3 ms | 41.7 ms | 0 |
| 22 | 138 | 1 | 30 | 36 | minor-third | normal; display dm-sans, body inter | 1093 | 219 | 800.2 ms | 110.1 ms | 41.3 ms | 0 |
| 23 | 947 | 89 | 222 | 0 | minor-third | roomy | 8277 | 1630 | 7.71 s | 682.5 ms | 56.8 ms | 0 |
| 24 | 1000 | 289 | 246 | 0 | major-third | tight (gutter 1, sectionGap -2); display dm-serif-display, body fraunces | 6568 | 1308 | 5.77 s | 1.01 s | 37.4 ms | 0 |
| 25 | 508 | 145 | 320 | 43 | major-third | normal; display fraunces, body space-grotesk | 3719 | 822 | 4.41 s | 534.3 ms | 49.5 ms | 0 |
| 26 | 621 | 189 | 34 | 153 | major-third | roomy (margin 1, rowGap 1, sectionGap -2) | 2750 | 517 | 3.05 s | 607.3 ms | 24.4 ms | 0 |
| 27 | 908 | 0 | 213 | 113 | perfect-fourth | tight | 6214 | 1256 | 9.83 s | 1.44 s | 66.4 ms | 0 |
| 28 | 963 | 94 | 395 | 474 | perfect-fourth | normal | 7345 | 1456 | 8.87 s | 1.12 s | 38.1 ms | 0 |
| 29 | 457 | 0 | 183 | 0 | perfect-fourth | roomy (gutter -1, rowGap -1, sectionGap -1) | 4667 | 958 | 5.19 s | 672.3 ms | 73.2 ms | 0 |
| 30 | 115 | 0 | 6 | 61 | augmented-fourth | tight; body dm-sans | 522 | 88 | 561.9 ms | 115.9 ms | 41.1 ms | 0 |
| 31 | 333 | 33 | 87 | 35 | augmented-fourth | normal (margin -1, gutter 2, rowGap 1, sectionGap 1); display space-grotesk, body space-grotesk | 2580 | 467 | 3.11 s | 330.5 ms | 67.3 ms | 0 |
| 32 | 1000 | 46 | 42 | 100 | augmented-fourth | roomy | 6483 | 1217 | 11.99 s | 1.16 s | 73.4 ms | 0 |
| 33 | 193 | 18 | 7 | 0 | perfect-fifth | tight | 899 | 172 | 867.7 ms | 173.1 ms | 23.1 ms | 0 |
| 34 | 844 | 0 | 194 | 89 | perfect-fifth | normal; display dm-serif-display, body dm-sans | 6398 | 1222 | 6.80 s | 860.8 ms | 56.9 ms | 0 |
| 35 | 267 | 3 | 96 | 0 | perfect-fifth | roomy; display space-grotesk, body inter | 2127 | 441 | 4.37 s | 456.6 ms | 82.1 ms | 0 |
| 36 | 976 | 48 | 371 | 283 | golden | tight | 9907 | 1702 | 10.87 s | 887.6 ms | 81.1 ms | 0 |
| 37 | 992 | 63 | 598 | 331 | golden | normal (rowGap -2, sectionGap 1) | 10967 | 1889 | 11.54 s | 1.11 s | 63.3 ms | 0 |
| 38 | 987 | 118 | 414 | 92 | golden | roomy | 7005 | 1355 | 11.16 s | 842.8 ms | 91.5 ms | 0 |
| 39 | 602 | 25 | 341 | 63 | minor-third | tight (gutter 2, rowGap 1) | 8702 | 1588 | 11.35 s | 1.19 s | 77.1 ms | 0 |
| 40 | 1000 | 0 | 633 | 223 | minor-third | normal | 11373 | 2304 | 19.12 s | 1.33 s | 102.5 ms | 0 |
| 41 | 861 | 83 | 331 | 85 | minor-third | roomy (margin -2, gutter -2, sectionGap 1); display lora, body dm-serif-display | 7191 | 1549 | 10.31 s | 1.10 s | 67.3 ms | 0 |
| 42 | 472 | 0 | 114 | 242 | major-third | tight | 5587 | 1105 | 6.36 s | 520.9 ms | 113.2 ms | 0 |
| 43 | 990 | 0 | 51 | 102 | major-third | normal; display space-grotesk, body inter | 5392 | 1092 | 6.02 s | 1.23 s | 45.7 ms | 0 |
| 44 | 999 | 0 | 413 | 250 | major-third | roomy | 7109 | 1559 | 14.96 s | 893.7 ms | 77.6 ms | 0 |
| 45 | 856 | 242 | 347 | 225 | perfect-fourth | tight (sectionGap -2) | 5890 | 1156 | 7.86 s | 1.07 s | 35.8 ms | 0 |
| 46 | 285 | 2 | 13 | 72 | perfect-fourth | normal; display fraunces | 1298 | 239 | 1.13 s | 252.0 ms | 22.3 ms | 0 |
| 47 | 942 | 286 | 579 | 77 | perfect-fourth | roomy; body lora | 6300 | 1464 | 7.37 s | 740.7 ms | 55.6 ms | 0 |
| 48 | 1000 | 100 | 56 | 0 | augmented-fourth | tight (margin 2, gutter 1, sectionGap -1); display space-grotesk, body inter | 4200 | 856 | 3.29 s | 1.42 s | 24.8 ms | 0 |
| 49 | 584 | 54 | 349 | 151 | augmented-fourth | normal; display fraunces, body space-grotesk | 6141 | 1070 | 7.47 s | 658.5 ms | 91.7 ms | 0 |
| 50 | 175 | 59 | 41 | 45 | augmented-fourth | roomy | 1048 | 183 | 812.6 ms | 145.1 ms | 28.8 ms | 0 |
| 51 | 152 | 0 | 10 | 77 | perfect-fifth | tight (gutter 2, rowGap -1, sectionGap 2); body inter | 1080 | 197 | 1.26 s | 138.4 ms | 71.7 ms | 0 |
| 52 | 1000 | 83 | 230 | 533 | perfect-fifth | normal | 5782 | 1052 | 9.61 s | 1.17 s | 76.5 ms | 0 |
| 53 | 811 | 0 | 487 | 72 | perfect-fifth | roomy; body space-grotesk | 10869 | 1936 | 17.25 s | 1.17 s | 122.5 ms | 0 |
| 54 | 625 | 48 | 381 | 0 | golden | tight | 7298 | 1299 | 7.25 s | 634.6 ms | 90.0 ms | 0 |
| 55 | 888 | 269 | 44 | 0 | golden | normal (margin 1, gutter 1, rowGap -2, sectionGap -2) | 3363 | 663 | 1.26 s | 664.4 ms | 20.9 ms | 0 |
| 56 | 1000 | 0 | 250 | 229 | golden | roomy | 9201 | 1651 | 10.30 s | 759.5 ms | 75.6 ms | 0 |
| 57 | 973 | 292 | 52 | 114 | minor-third | tight (margin 2, gutter -1, sectionGap -2); display lora | 4677 | 869 | 2.70 s | 630.7 ms | 27.2 ms | 0 |
| 58 | 628 | 60 | 38 | 169 | minor-third | normal; body inter | 4531 | 834 | 3.52 s | 464.4 ms | 40.6 ms | 0 |
| 59 | 644 | 8 | 43 | 160 | minor-third | roomy; display dm-serif-display, body lora | 3416 | 646 | 1.77 s | 431.0 ms | 28.3 ms | 0 |
| 60 | 987 | 9 | 412 | 230 | major-third | tight; display dm-sans, body lora | 8987 | 1765 | 8.15 s | 904.5 ms | 45.9 ms | 0 |
| 61 | 232 | 0 | 15 | 0 | major-third | normal | 2094 | 379 | 1.86 s | 170.7 ms | 26.5 ms | 0 |
| 62 | 449 | 19 | 31 | 195 | major-third | roomy; display dm-serif-display | 2928 | 523 | 2.40 s | 296.6 ms | 45.4 ms | 0 |
| 63 | 884 | 0 | 214 | 211 | perfect-fourth | tight; display inter, body space-grotesk | 7264 | 1370 | 11.26 s | 737.3 ms | 63.8 ms | 0 |
| 64 | 1000 | 313 | 596 | 91 | perfect-fourth | normal; display fraunces, body fraunces | 9874 | 2046 | 6.24 s | 754.4 ms | 12.2 ms | 0 |
| 65 | 201 | 1 | 88 | 0 | perfect-fourth | roomy | 1694 | 352 | 1.15 s | 128.7 ms | 40.4 ms | 0 |
| 66 | 827 | 6 | 321 | 434 | augmented-fourth | tight (margin 2, gutter 2, rowGap 2, sectionGap 2) | 7120 | 1230 | 5.51 s | 627.4 ms | 46.6 ms | 0 |
| 67 | 257 | 87 | 59 | 0 | augmented-fourth | normal | 1666 | 311 | 1.46 s | 224.9 ms | 23.5 ms | 0 |
| 68 | 977 | 48 | 422 | 454 | augmented-fourth | roomy; display dm-serif-display, body space-grotesk | 8572 | 1518 | 10.44 s | 1.15 s | 65.2 ms | 0 |
| 69 | 698 | 5 | 296 | 340 | perfect-fifth | tight | 6189 | 1082 | 7.68 s | 638.4 ms | 70.8 ms | 0 |
| 70 | 704 | 219 | 291 | 0 | perfect-fifth | normal | 5779 | 1047 | 5.07 s | 1.22 s | 84.9 ms | 0 |
| 71 | 897 | 256 | 372 | 0 | perfect-fifth | roomy; display fraunces | 7003 | 1364 | 8.25 s | 979.5 ms | 75.1 ms | 0 |
| 72 | 1000 | 66 | 241 | 100 | golden | tight (margin 1, rowGap 1, sectionGap -1); body fraunces | 8147 | 1553 | 7.73 s | 1.23 s | 47.4 ms | 0 |
| 73 | 805 | 75 | 36 | 0 | golden | normal | 4758 | 915 | 5.64 s | 583.0 ms | 43.7 ms | 0 |
| 74 | 917 | 0 | 244 | 440 | golden | roomy | 7003 | 1236 | 6.86 s | 730.2 ms | 52.9 ms | 0 |
| 75 | 668 | 8 | 403 | 176 | minor-third | tight | 9565 | 1756 | 6.81 s | 504.0 ms | 80.5 ms | 0 |
| 76 | 979 | 9 | 603 | 367 | minor-third | normal (margin -1, gutter 1, rowGap -2, sectionGap -2); display space-grotesk, body fraunces | 9632 | 1935 | 8.70 s | 862.7 ms | 58.1 ms | 0 |
| 77 | 489 | 134 | 198 | 46 | minor-third | roomy | 5413 | 997 | 3.55 s | 455.3 ms | 27.2 ms | 0 |
| 78 | 223 | 4 | 98 | 53 | major-third | tight; display inter, body dm-sans | 1654 | 344 | 1.79 s | 185.1 ms | 27.2 ms | 0 |
| 79 | 335 | 20 | 187 | 128 | major-third | normal (margin 2, gutter 2, rowGap 2, sectionGap 1) | 3183 | 635 | 2.57 s | 269.4 ms | 53.3 ms | 0 |
| 80 | 1000 | 51 | 589 | 360 | major-third | roomy | 9437 | 1946 | 10.04 s | 920.6 ms | 59.8 ms | 0 |
| 81 | 579 | 0 | 36 | 151 | perfect-fourth | tight | 2972 | 565 | 3.70 s | 654.5 ms | 37.8 ms | 0 |
| 82 | 904 | 254 | 552 | 98 | perfect-fourth | normal (margin -1, gutter 1, rowGap 1, sectionGap -2) | 6931 | 1477 | 6.84 s | 671.2 ms | 49.4 ms | 0 |
| 83 | 936 | 275 | 224 | 0 | perfect-fourth | roomy (margin -2, gutter -1, rowGap -2, sectionGap 2); display lora, body dm-serif-display | 6070 | 1271 | 5.22 s | 698.8 ms | 23.6 ms | 0 |
| 84 | 994 | 4 | 254 | 0 | augmented-fourth | tight (margin 2, sectionGap 2) | 7481 | 1486 | 10.61 s | 939.3 ms | 66.9 ms | 0 |
| 85 | 211 | 65 | 59 | 26 | augmented-fourth | normal; display space-grotesk, body space-grotesk | 1223 | 221 | 933.7 ms | 155.8 ms | 53.6 ms | 0 |
| 86 | 8 | 0 | 4 | 1 | augmented-fourth | roomy; display lora, body fraunces | 79 | 15 | 51.9 ms | 7.6 ms | 29.0 ms | 0 |
| 87 | 985 | 0 | 599 | 251 | perfect-fifth | tight (margin 2, rowGap -1) | 8102 | 1562 | 13.82 s | 928.3 ms | 101.6 ms | 0 |
| 88 | 1000 | 114 | 590 | 89 | perfect-fifth | normal | 9196 | 1857 | 11.35 s | 727.0 ms | 75.2 ms | 0 |
| 89 | 786 | 37 | 495 | 177 | perfect-fifth | roomy (gutter 1, sectionGap 1) | 8927 | 1637 | 10.28 s | 770.9 ms | 102.0 ms | 0 |
| 90 | 315 | 11 | 138 | 150 | golden | tight | 2538 | 460 | 3.72 s | 300.9 ms | 54.5 ms | 0 |
| 91 | 946 | 6 | 353 | 504 | golden | normal; display dm-serif-display | 9670 | 1650 | 10.41 s | 1.25 s | 77.5 ms | 0 |
| 92 | 986 | 113 | 231 | 475 | golden | roomy; display inter, body inter | 7420 | 1359 | 9.60 s | 934.0 ms | 78.4 ms | 0 |
| 93 | 304 | 9 | 8 | 34 | minor-third | tight; display lora, body space-grotesk | 1277 | 247 | 804.7 ms | 218.0 ms | 24.0 ms | 0 |
| 94 | 289 | 1 | 81 | 0 | minor-third | normal | 2340 | 498 | 1.77 s | 230.6 ms | 26.9 ms | 0 |
| 95 | 278 | 3 | 13 | 40 | minor-third | roomy; display dm-sans, body dm-serif-display | 1731 | 343 | 1.01 s | 209.1 ms | 23.9 ms | 0 |
| 96 | 1000 | 10 | 399 | 507 | major-third | tight (gutter 1, rowGap 1) | 8517 | 1780 | 10.94 s | 854.3 ms | 54.0 ms | 0 |
| 97 | 752 | 9 | 38 | 0 | major-third | normal (margin 2, gutter -2, rowGap 2) | 6073 | 1196 | 5.67 s | 494.2 ms | 54.1 ms | 0 |
| 98 | 20 | 0 | 10 | 0 | major-third | roomy (margin 1, gutter 2, rowGap -2); display lora, body space-grotesk | 125 | 29 | 145.6 ms | 11.3 ms | 37.9 ms | 0 |
| 99 | 96 | 6 | 25 | 12 | perfect-fourth | tight; display dm-serif-display, body dm-serif-display | 750 | 143 | 411.5 ms | 62.4 ms | 23.4 ms | 0 |
