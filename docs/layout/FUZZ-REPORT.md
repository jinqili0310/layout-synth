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
| Kinds | 6285 headings, 21671 images, 13523 composites; 30 pages without headings |
| Heuristics | augmented-fourth, golden, major-third, minor-third, perfect-fifth, perfect-fourth |
| Densities | normal, roomy, tight; 18 heuristic x density pairs |
| Widths checked | 2241 per page (320 to 2560 px, every integer, with the device table's image cap), 224100 in all |
| Row instances | 592929 in all; largest layout 3.04 MB |
| Edits | 1100 in all: 200 inserts, 200 deletes, 300 updates, 200 moves, 200 splices (undos included; a move counts once) |
| **Violations** | **0** |
| **Edit-and-undo identity failures** | **0** of 500 |
| **Edits unequal to a full solve** | **0** of 200 |
| Run time | 1233.53 s |

## Violations by kind

None.

## Failed edits

None.

## Timings

| | Count | Median | p95 | Max |
|---|---|---|---|---|
| Full solve | 100 | 3.45 s | 9.90 s | 10.95 s |
| Verify (2,241 widths) | 100 | 384.8 ms | 598.3 ms | 847.5 ms |
| Single edit | 1100 | 34.0 ms | 95.0 ms | 328.8 ms |

## Pages

| Page | Blocks | Headings | Images | Composites | Heuristic | Density | Instances | KB | Solve | Verify | Edit (median) | Failures |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1000 | 298 | 620 | 82 | golden | tight | 9396 | 1650 | 4.11 s | 500.2 ms | 48.0 ms | 0 |
| 1 | 11 | 0 | 6 | 2 | golden | normal | 97 | 16 | 71.4 ms | 5.8 ms | 32.2 ms | 0 |
| 2 | 213 | 12 | 15 | 24 | golden | roomy | 1163 | 206 | 376.9 ms | 102.6 ms | 15.0 ms | 0 |
| 3 | 331 | 0 | 18 | 176 | minor-third | tight | 2391 | 392 | 1.60 s | 160.8 ms | 34.0 ms | 0 |
| 4 | 998 | 300 | 242 | 0 | minor-third | normal | 6188 | 1158 | 2.23 s | 432.3 ms | 15.2 ms | 0 |
| 5 | 511 | 52 | 225 | 234 | minor-third | roomy | 4695 | 869 | 2.92 s | 217.8 ms | 30.0 ms | 0 |
| 6 | 871 | 38 | 502 | 331 | major-third | tight | 10991 | 1999 | 7.87 s | 396.2 ms | 50.9 ms | 0 |
| 7 | 792 | 0 | 467 | 210 | major-third | normal | 8352 | 1580 | 5.71 s | 371.9 ms | 48.9 ms | 0 |
| 8 | 1000 | 0 | 616 | 230 | major-third | roomy | 13811 | 2555 | 9.95 s | 517.6 ms | 74.1 ms | 0 |
| 9 | 69 | 0 | 32 | 0 | perfect-fourth | tight | 517 | 106 | 298.0 ms | 29.1 ms | 19.2 ms | 0 |
| 10 | 152 | 13 | 10 | 0 | perfect-fourth | normal | 706 | 130 | 186.6 ms | 66.4 ms | 9.0 ms | 0 |
| 11 | 530 | 0 | 312 | 52 | perfect-fourth | roomy | 4525 | 960 | 3.75 s | 234.9 ms | 47.9 ms | 0 |
| 12 | 952 | 0 | 57 | 251 | augmented-fourth | tight | 5553 | 925 | 3.08 s | 489.6 ms | 32.9 ms | 0 |
| 13 | 891 | 39 | 227 | 238 | augmented-fourth | normal | 6946 | 1183 | 4.67 s | 433.6 ms | 21.8 ms | 0 |
| 14 | 388 | 44 | 21 | 0 | augmented-fourth | roomy | 2959 | 495 | 1.83 s | 208.7 ms | 38.1 ms | 0 |
| 15 | 14 | 0 | 5 | 0 | perfect-fifth | tight | 115 | 20 | 57.0 ms | 6.4 ms | 13.3 ms | 0 |
| 16 | 1000 | 316 | 56 | 487 | perfect-fifth | normal | 5373 | 846 | 2.53 s | 414.2 ms | 27.5 ms | 0 |
| 17 | 964 | 0 | 44 | 0 | perfect-fifth | roomy | 4695 | 894 | 1.61 s | 494.3 ms | 13.0 ms | 0 |
| 18 | 272 | 7 | 20 | 64 | golden | tight | 2334 | 388 | 1.61 s | 145.3 ms | 38.2 ms | 0 |
| 19 | 439 | 133 | 24 | 96 | golden | normal | 1993 | 319 | 948.1 ms | 183.0 ms | 21.7 ms | 0 |
| 20 | 998 | 9 | 43 | 96 | golden | roomy | 5697 | 1001 | 3.12 s | 572.6 ms | 29.7 ms | 0 |
| 21 | 491 | 25 | 126 | 57 | minor-third | tight | 5338 | 950 | 2.83 s | 254.4 ms | 37.6 ms | 0 |
| 22 | 138 | 0 | 28 | 44 | minor-third | normal | 944 | 171 | 551.1 ms | 60.7 ms | 26.4 ms | 0 |
| 23 | 947 | 86 | 211 | 0 | minor-third | roomy | 10997 | 1896 | 5.45 s | 545.3 ms | 46.4 ms | 0 |
| 24 | 1000 | 334 | 236 | 0 | major-third | tight | 6627 | 1238 | 3.08 s | 447.6 ms | 16.4 ms | 0 |
| 25 | 508 | 151 | 301 | 56 | major-third | normal | 3384 | 738 | 2.09 s | 180.2 ms | 22.0 ms | 0 |
| 26 | 621 | 158 | 27 | 166 | major-third | roomy | 3162 | 533 | 1.29 s | 262.1 ms | 13.1 ms | 0 |
| 27 | 908 | 0 | 218 | 99 | perfect-fourth | tight | 6492 | 1202 | 3.55 s | 434.2 ms | 30.4 ms | 0 |
| 28 | 963 | 100 | 365 | 498 | perfect-fourth | normal | 7954 | 1477 | 5.49 s | 421.8 ms | 27.5 ms | 0 |
| 29 | 457 | 0 | 185 | 0 | perfect-fourth | roomy | 3933 | 770 | 2.17 s | 214.9 ms | 32.0 ms | 0 |
| 30 | 115 | 0 | 9 | 55 | augmented-fourth | tight | 834 | 135 | 492.1 ms | 55.5 ms | 27.5 ms | 0 |
| 31 | 333 | 38 | 77 | 35 | augmented-fourth | normal | 3040 | 513 | 1.83 s | 168.0 ms | 42.0 ms | 0 |
| 32 | 1000 | 48 | 57 | 101 | augmented-fourth | roomy | 8064 | 1329 | 5.42 s | 590.6 ms | 43.0 ms | 0 |
| 33 | 193 | 18 | 8 | 0 | perfect-fifth | tight | 910 | 166 | 340.8 ms | 88.1 ms | 15.5 ms | 0 |
| 34 | 844 | 0 | 216 | 77 | perfect-fifth | normal | 7032 | 1218 | 4.24 s | 468.8 ms | 35.7 ms | 0 |
| 35 | 267 | 0 | 105 | 0 | perfect-fifth | roomy | 3251 | 548 | 1.49 s | 138.6 ms | 39.0 ms | 0 |
| 36 | 976 | 52 | 389 | 240 | golden | tight | 12987 | 2104 | 6.18 s | 467.2 ms | 56.0 ms | 0 |
| 37 | 992 | 61 | 583 | 348 | golden | normal | 12865 | 2102 | 6.88 s | 452.4 ms | 37.0 ms | 0 |
| 38 | 987 | 106 | 390 | 102 | golden | roomy | 9948 | 1719 | 5.39 s | 512.0 ms | 36.2 ms | 0 |
| 39 | 602 | 23 | 374 | 57 | minor-third | tight | 8975 | 1603 | 5.32 s | 294.4 ms | 61.4 ms | 0 |
| 40 | 1000 | 0 | 629 | 233 | minor-third | normal | 17086 | 3040 | 9.90 s | 508.7 ms | 65.6 ms | 0 |
| 41 | 861 | 80 | 350 | 89 | minor-third | roomy | 8033 | 1527 | 4.59 s | 446.4 ms | 44.4 ms | 0 |
| 42 | 472 | 0 | 112 | 250 | major-third | tight | 4696 | 810 | 3.54 s | 239.8 ms | 55.2 ms | 0 |
| 43 | 990 | 0 | 46 | 89 | major-third | normal | 5010 | 876 | 2.37 s | 455.6 ms | 18.4 ms | 0 |
| 44 | 999 | 0 | 404 | 280 | major-third | roomy | 11166 | 2063 | 8.51 s | 528.9 ms | 56.0 ms | 0 |
| 45 | 856 | 262 | 339 | 216 | perfect-fourth | tight | 6584 | 1225 | 4.29 s | 364.6 ms | 18.8 ms | 0 |
| 46 | 285 | 2 | 13 | 61 | perfect-fourth | normal | 1523 | 267 | 627.7 ms | 127.6 ms | 20.5 ms | 0 |
| 47 | 942 | 257 | 586 | 99 | perfect-fourth | roomy | 6798 | 1505 | 4.79 s | 367.5 ms | 26.5 ms | 0 |
| 48 | 1000 | 112 | 49 | 0 | augmented-fourth | tight | 4591 | 814 | 1.14 s | 449.3 ms | 13.6 ms | 0 |
| 49 | 584 | 64 | 354 | 139 | augmented-fourth | normal | 7087 | 1179 | 3.89 s | 263.3 ms | 48.9 ms | 0 |
| 50 | 175 | 55 | 48 | 39 | augmented-fourth | roomy | 1425 | 233 | 515.5 ms | 75.7 ms | 15.9 ms | 0 |
| 51 | 152 | 0 | 10 | 72 | perfect-fifth | tight | 977 | 161 | 679.0 ms | 79.0 ms | 36.0 ms | 0 |
| 52 | 1000 | 100 | 240 | 504 | perfect-fifth | normal | 7784 | 1278 | 5.45 s | 505.0 ms | 31.3 ms | 0 |
| 53 | 811 | 0 | 496 | 70 | perfect-fifth | roomy | 12760 | 2131 | 7.82 s | 424.8 ms | 74.4 ms | 0 |
| 54 | 625 | 66 | 385 | 0 | golden | tight | 8211 | 1386 | 4.44 s | 350.1 ms | 62.7 ms | 0 |
| 55 | 888 | 270 | 49 | 0 | golden | normal | 3994 | 646 | 1.28 s | 460.4 ms | 21.4 ms | 0 |
| 56 | 1000 | 0 | 265 | 232 | golden | roomy | 10303 | 1730 | 9.20 s | 590.4 ms | 62.7 ms | 0 |
| 57 | 973 | 255 | 56 | 112 | minor-third | tight | 4621 | 806 | 1.88 s | 423.0 ms | 18.0 ms | 0 |
| 58 | 628 | 60 | 34 | 160 | minor-third | normal | 3913 | 688 | 3.77 s | 598.3 ms | 33.3 ms | 0 |
| 59 | 644 | 12 | 31 | 142 | minor-third | roomy | 4005 | 706 | 1.92 s | 399.0 ms | 20.6 ms | 0 |
| 60 | 987 | 9 | 401 | 237 | major-third | tight | 8589 | 1621 | 6.00 s | 485.1 ms | 34.1 ms | 0 |
| 61 | 232 | 0 | 10 | 0 | major-third | normal | 1827 | 311 | 1.13 s | 129.8 ms | 26.9 ms | 0 |
| 62 | 449 | 26 | 22 | 223 | major-third | roomy | 3304 | 543 | 2.39 s | 229.4 ms | 33.5 ms | 0 |
| 63 | 884 | 0 | 227 | 204 | perfect-fourth | tight | 7666 | 1377 | 5.61 s | 468.2 ms | 38.4 ms | 0 |
| 64 | 1000 | 283 | 610 | 107 | perfect-fourth | normal | 11300 | 2088 | 5.68 s | 420.7 ms | 21.4 ms | 0 |
| 65 | 201 | 3 | 80 | 0 | perfect-fourth | roomy | 1792 | 341 | 854.0 ms | 98.4 ms | 23.9 ms | 0 |
| 66 | 827 | 7 | 295 | 444 | augmented-fourth | tight | 8701 | 1406 | 4.93 s | 384.8 ms | 36.7 ms | 0 |
| 67 | 257 | 90 | 46 | 0 | augmented-fourth | normal | 1403 | 242 | 679.2 ms | 109.5 ms | 22.2 ms | 0 |
| 68 | 977 | 46 | 378 | 499 | augmented-fourth | roomy | 9705 | 1608 | 6.06 s | 477.5 ms | 50.3 ms | 0 |
| 69 | 698 | 4 | 293 | 335 | perfect-fifth | tight | 6663 | 1125 | 5.83 s | 334.0 ms | 58.7 ms | 0 |
| 70 | 704 | 217 | 288 | 0 | perfect-fifth | normal | 8167 | 1333 | 2.36 s | 330.2 ms | 35.3 ms | 0 |
| 71 | 897 | 269 | 375 | 0 | perfect-fifth | roomy | 8002 | 1367 | 3.44 s | 421.1 ms | 31.7 ms | 0 |
| 72 | 1000 | 37 | 263 | 98 | golden | tight | 9727 | 1602 | 3.58 s | 551.9 ms | 20.7 ms | 0 |
| 73 | 805 | 82 | 48 | 0 | golden | normal | 5079 | 899 | 3.45 s | 460.6 ms | 32.4 ms | 0 |
| 74 | 917 | 0 | 240 | 454 | golden | roomy | 8646 | 1453 | 5.99 s | 475.1 ms | 46.4 ms | 0 |
| 75 | 668 | 8 | 403 | 168 | minor-third | tight | 9592 | 1669 | 5.97 s | 318.7 ms | 50.6 ms | 0 |
| 76 | 979 | 9 | 605 | 365 | minor-third | normal | 11574 | 2161 | 7.30 s | 455.0 ms | 41.6 ms | 0 |
| 77 | 489 | 135 | 209 | 41 | minor-third | roomy | 4805 | 882 | 2.11 s | 219.0 ms | 18.7 ms | 0 |
| 78 | 223 | 0 | 88 | 57 | major-third | tight | 2109 | 400 | 1.23 s | 108.7 ms | 25.7 ms | 0 |
| 79 | 335 | 23 | 196 | 116 | major-third | normal | 3218 | 616 | 2.07 s | 141.6 ms | 39.6 ms | 0 |
| 80 | 1000 | 50 | 561 | 389 | major-third | roomy | 8785 | 1755 | 7.30 s | 508.0 ms | 47.6 ms | 0 |
| 81 | 579 | 0 | 33 | 152 | perfect-fourth | tight | 3268 | 574 | 2.22 s | 327.3 ms | 22.5 ms | 0 |
| 82 | 904 | 269 | 534 | 101 | perfect-fourth | normal | 7958 | 1609 | 5.22 s | 363.3 ms | 45.1 ms | 0 |
| 83 | 936 | 285 | 230 | 0 | perfect-fourth | roomy | 6719 | 1257 | 3.76 s | 456.5 ms | 27.3 ms | 0 |
| 84 | 994 | 11 | 245 | 0 | augmented-fourth | tight | 9224 | 1585 | 6.41 s | 561.0 ms | 47.1 ms | 0 |
| 85 | 211 | 65 | 59 | 18 | augmented-fourth | normal | 1353 | 242 | 635.9 ms | 94.5 ms | 15.7 ms | 0 |
| 86 | 8 | 0 | 3 | 0 | augmented-fourth | roomy | 57 | 12 | 31.4 ms | 4.5 ms | 18.3 ms | 0 |
| 87 | 985 | 0 | 586 | 250 | perfect-fifth | tight | 13518 | 2236 | 7.10 s | 488.0 ms | 48.5 ms | 0 |
| 88 | 1000 | 100 | 596 | 88 | perfect-fifth | normal | 12077 | 2109 | 9.38 s | 488.9 ms | 86.0 ms | 0 |
| 89 | 786 | 44 | 467 | 190 | perfect-fifth | roomy | 8557 | 1494 | 8.99 s | 534.7 ms | 83.2 ms | 0 |
| 90 | 315 | 16 | 118 | 168 | golden | tight | 3112 | 519 | 3.46 s | 237.6 ms | 81.1 ms | 0 |
| 91 | 946 | 13 | 371 | 461 | golden | normal | 11513 | 1902 | 10.95 s | 769.0 ms | 94.6 ms | 0 |
| 92 | 986 | 89 | 234 | 516 | golden | roomy | 8485 | 1397 | 10.56 s | 847.5 ms | 92.9 ms | 0 |
| 93 | 304 | 10 | 16 | 21 | minor-third | tight | 1505 | 262 | 845.1 ms | 224.5 ms | 19.7 ms | 0 |
| 94 | 289 | 4 | 74 | 0 | minor-third | normal | 1972 | 396 | 1.48 s | 222.0 ms | 25.7 ms | 0 |
| 95 | 278 | 1 | 10 | 26 | minor-third | roomy | 1531 | 273 | 776.1 ms | 206.8 ms | 16.2 ms | 0 |
| 96 | 1000 | 14 | 413 | 492 | major-third | tight | 8632 | 1593 | 10.39 s | 747.6 ms | 64.0 ms | 0 |
| 97 | 752 | 8 | 49 | 0 | major-third | normal | 5980 | 1071 | 5.55 s | 692.8 ms | 34.4 ms | 0 |
| 98 | 20 | 0 | 11 | 0 | major-third | roomy | 295 | 51 | 172.0 ms | 14.6 ms | 52.8 ms | 0 |
| 99 | 96 | 2 | 21 | 8 | perfect-fourth | tight | 718 | 125 | 456.0 ms | 69.3 ms | 18.8 ms | 0 |
