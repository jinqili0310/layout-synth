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
| Widths checked | 2241 per page (320 to 2560 px, every integer, with the device table's image cap), 224100 in all |
| Row instances | 576265 in all; largest layout 2.34 MB |
| Edits | 1100 in all: 200 inserts, 200 deletes, 300 updates, 200 moves, 200 splices (undos included; a move counts once) |
| **Violations** | **0** |
| **Edit-and-undo identity failures** | **0** of 500 |
| **Edits unequal to a full solve** | **0** of 200 |
| Run time | 1070.26 s |

## Violations by kind

None.

## Failed edits

None.

## Timings

| | Count | Median | p95 | Max |
|---|---|---|---|---|
| Full solve | 100 | 2.99 s | 7.31 s | 9.84 s |
| Verify (2,241 widths) | 100 | 362.1 ms | 527.9 ms | 574.3 ms |
| Single edit | 1100 | 31.4 ms | 86.3 ms | 227.7 ms |

## Pages

| Page | Blocks | Headings | Images | Composites | Heuristic | Instances | KB | Solve | Verify | Edit (median) | Failures |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1000 | 298 | 620 | 82 | augmented-fourth | 7258 | 1345 | 4.42 s | 496.2 ms | 53.5 ms | 0 |
| 1 | 11 | 0 | 6 | 2 | perfect-fourth | 100 | 18 | 65.5 ms | 9.1 ms | 31.0 ms | 0 |
| 2 | 213 | 12 | 15 | 24 | minor-third | 1138 | 201 | 335.2 ms | 95.5 ms | 13.9 ms | 0 |
| 3 | 331 | 0 | 18 | 176 | major-third | 2277 | 379 | 1.46 s | 147.6 ms | 33.6 ms | 0 |
| 4 | 998 | 300 | 242 | 0 | perfect-fifth | 7111 | 1206 | 2.18 s | 444.0 ms | 18.6 ms | 0 |
| 5 | 511 | 52 | 225 | 234 | perfect-fourth | 5246 | 936 | 2.76 s | 216.3 ms | 29.0 ms | 0 |
| 6 | 871 | 38 | 502 | 331 | perfect-fourth | 10259 | 1853 | 7.31 s | 388.5 ms | 58.3 ms | 0 |
| 7 | 792 | 0 | 467 | 210 | major-third | 8352 | 1580 | 5.57 s | 387.3 ms | 49.6 ms | 0 |
| 8 | 1000 | 0 | 616 | 230 | augmented-fourth | 10843 | 1891 | 9.84 s | 479.1 ms | 88.5 ms | 0 |
| 9 | 69 | 0 | 32 | 0 | perfect-fourth | 623 | 124 | 292.4 ms | 31.2 ms | 21.4 ms | 0 |
| 10 | 152 | 13 | 10 | 0 | augmented-fourth | 773 | 137 | 190.4 ms | 69.5 ms | 7.0 ms | 0 |
| 11 | 530 | 0 | 312 | 52 | major-third | 5070 | 1021 | 3.44 s | 237.1 ms | 40.7 ms | 0 |
| 12 | 952 | 0 | 57 | 251 | major-third | 5623 | 965 | 2.70 s | 470.6 ms | 29.9 ms | 0 |
| 13 | 891 | 39 | 227 | 238 | perfect-fifth | 8579 | 1435 | 4.31 s | 491.8 ms | 22.1 ms | 0 |
| 14 | 388 | 44 | 21 | 0 | augmented-fourth | 2874 | 477 | 1.68 s | 201.7 ms | 31.9 ms | 0 |
| 15 | 14 | 0 | 5 | 0 | perfect-fifth | 119 | 21 | 55.8 ms | 6.4 ms | 14.6 ms | 0 |
| 16 | 1000 | 316 | 56 | 487 | major-third | 5017 | 802 | 2.13 s | 376.4 ms | 21.3 ms | 0 |
| 17 | 964 | 0 | 44 | 0 | golden | 4579 | 851 | 1.46 s | 472.0 ms | 10.8 ms | 0 |
| 18 | 272 | 7 | 20 | 64 | augmented-fourth | 2303 | 383 | 1.56 s | 143.7 ms | 42.8 ms | 0 |
| 19 | 439 | 133 | 24 | 96 | minor-third | 1902 | 317 | 852.7 ms | 173.2 ms | 19.7 ms | 0 |
| 20 | 998 | 9 | 43 | 96 | golden | 5651 | 978 | 2.71 s | 546.6 ms | 26.7 ms | 0 |
| 21 | 491 | 25 | 126 | 57 | major-third | 4559 | 827 | 2.55 s | 241.7 ms | 43.6 ms | 0 |
| 22 | 138 | 0 | 28 | 44 | major-third | 982 | 172 | 515.3 ms | 59.5 ms | 30.2 ms | 0 |
| 23 | 947 | 86 | 211 | 0 | perfect-fourth | 9298 | 1625 | 4.84 s | 510.5 ms | 43.2 ms | 0 |
| 24 | 1000 | 334 | 236 | 0 | perfect-fifth | 7831 | 1331 | 3.15 s | 478.4 ms | 18.7 ms | 0 |
| 25 | 508 | 151 | 301 | 56 | perfect-fourth | 4924 | 968 | 2.27 s | 194.7 ms | 26.1 ms | 0 |
| 26 | 621 | 158 | 27 | 166 | major-third | 3047 | 510 | 1.22 s | 255.4 ms | 16.2 ms | 0 |
| 27 | 908 | 0 | 218 | 99 | perfect-fourth | 6803 | 1261 | 3.47 s | 454.6 ms | 25.5 ms | 0 |
| 28 | 963 | 100 | 365 | 498 | major-third | 7123 | 1353 | 5.32 s | 393.2 ms | 29.4 ms | 0 |
| 29 | 457 | 0 | 185 | 0 | major-third | 4131 | 785 | 1.95 s | 216.3 ms | 29.5 ms | 0 |
| 30 | 115 | 0 | 9 | 55 | augmented-fourth | 886 | 144 | 495.7 ms | 55.6 ms | 31.1 ms | 0 |
| 31 | 333 | 38 | 77 | 35 | golden | 3086 | 512 | 1.69 s | 167.4 ms | 40.6 ms | 0 |
| 32 | 1000 | 48 | 57 | 101 | perfect-fourth | 7806 | 1294 | 4.66 s | 573.3 ms | 42.3 ms | 0 |
| 33 | 193 | 18 | 8 | 0 | perfect-fourth | 949 | 176 | 293.8 ms | 88.5 ms | 12.2 ms | 0 |
| 34 | 844 | 0 | 216 | 77 | golden | 6635 | 1150 | 3.89 s | 452.5 ms | 33.8 ms | 0 |
| 35 | 267 | 0 | 105 | 0 | perfect-fifth | 3655 | 602 | 1.34 s | 139.1 ms | 35.8 ms | 0 |
| 36 | 976 | 52 | 389 | 240 | perfect-fourth | 11875 | 2074 | 5.87 s | 469.9 ms | 57.7 ms | 0 |
| 37 | 992 | 61 | 583 | 348 | augmented-fourth | 10660 | 1802 | 6.28 s | 432.3 ms | 35.2 ms | 0 |
| 38 | 987 | 106 | 390 | 102 | golden | 8278 | 1445 | 4.95 s | 467.7 ms | 37.8 ms | 0 |
| 39 | 602 | 23 | 374 | 57 | perfect-fifth | 7875 | 1350 | 5.38 s | 313.9 ms | 74.4 ms | 0 |
| 40 | 1000 | 0 | 629 | 233 | perfect-fourth | 12322 | 2303 | 8.87 s | 460.0 ms | 65.4 ms | 0 |
| 41 | 861 | 80 | 350 | 89 | perfect-fourth | 7937 | 1518 | 3.92 s | 417.0 ms | 38.7 ms | 0 |
| 42 | 472 | 0 | 112 | 250 | perfect-fourth | 4658 | 797 | 3.17 s | 233.1 ms | 54.2 ms | 0 |
| 43 | 990 | 0 | 46 | 89 | perfect-fifth | 5317 | 918 | 2.44 s | 479.7 ms | 20.8 ms | 0 |
| 44 | 999 | 0 | 404 | 280 | golden | 10965 | 1884 | 8.64 s | 519.3 ms | 61.7 ms | 0 |
| 45 | 856 | 262 | 339 | 216 | minor-third | 7513 | 1384 | 3.80 s | 339.0 ms | 18.4 ms | 0 |
| 46 | 285 | 2 | 13 | 61 | perfect-fourth | 1523 | 267 | 589.0 ms | 125.6 ms | 19.7 ms | 0 |
| 47 | 942 | 257 | 586 | 99 | perfect-fifth | 9768 | 1690 | 4.34 s | 379.4 ms | 29.3 ms | 0 |
| 48 | 1000 | 112 | 49 | 0 | perfect-fifth | 4653 | 843 | 1.10 s | 464.8 ms | 13.4 ms | 0 |
| 49 | 584 | 64 | 354 | 139 | augmented-fourth | 7087 | 1179 | 3.79 s | 262.7 ms | 48.5 ms | 0 |
| 50 | 175 | 55 | 48 | 39 | perfect-fifth | 1801 | 283 | 494.5 ms | 74.9 ms | 15.1 ms | 0 |
| 51 | 152 | 0 | 10 | 72 | augmented-fourth | 953 | 158 | 514.7 ms | 67.4 ms | 32.8 ms | 0 |
| 52 | 1000 | 100 | 240 | 504 | augmented-fourth | 7670 | 1254 | 5.14 s | 475.5 ms | 28.8 ms | 0 |
| 53 | 811 | 0 | 496 | 70 | perfect-fifth | 13158 | 2165 | 6.86 s | 398.5 ms | 71.3 ms | 0 |
| 54 | 625 | 66 | 385 | 0 | perfect-fourth | 6466 | 1314 | 3.44 s | 273.4 ms | 48.7 ms | 0 |
| 55 | 888 | 270 | 49 | 0 | perfect-fifth | 4109 | 673 | 1.02 s | 393.9 ms | 18.4 ms | 0 |
| 56 | 1000 | 0 | 265 | 232 | augmented-fourth | 9308 | 1578 | 7.17 s | 527.9 ms | 48.9 ms | 0 |
| 57 | 973 | 255 | 56 | 112 | perfect-fourth | 4397 | 782 | 1.68 s | 439.8 ms | 17.1 ms | 0 |
| 58 | 628 | 60 | 34 | 160 | augmented-fourth | 3905 | 677 | 2.69 s | 314.3 ms | 21.9 ms | 0 |
| 59 | 644 | 12 | 31 | 142 | perfect-fifth | 3869 | 667 | 1.44 s | 308.9 ms | 21.7 ms | 0 |
| 60 | 987 | 9 | 401 | 237 | major-third | 8442 | 1615 | 5.23 s | 451.7 ms | 33.8 ms | 0 |
| 61 | 232 | 0 | 10 | 0 | minor-third | 1843 | 313 | 1.02 s | 127.9 ms | 24.9 ms | 0 |
| 62 | 449 | 26 | 22 | 223 | perfect-fifth | 2995 | 473 | 2.27 s | 217.9 ms | 35.5 ms | 0 |
| 63 | 884 | 0 | 227 | 204 | major-third | 8534 | 1537 | 5.46 s | 456.1 ms | 36.8 ms | 0 |
| 64 | 1000 | 283 | 610 | 107 | augmented-fourth | 8553 | 1513 | 5.80 s | 419.1 ms | 21.5 ms | 0 |
| 65 | 201 | 3 | 80 | 0 | major-third | 1817 | 338 | 771.3 ms | 96.4 ms | 22.6 ms | 0 |
| 66 | 827 | 7 | 295 | 444 | golden | 8291 | 1349 | 4.78 s | 379.4 ms | 38.3 ms | 0 |
| 67 | 257 | 90 | 46 | 0 | golden | 1664 | 279 | 620.5 ms | 108.5 ms | 21.9 ms | 0 |
| 68 | 977 | 46 | 378 | 499 | minor-third | 8370 | 1552 | 5.33 s | 417.9 ms | 37.0 ms | 0 |
| 69 | 698 | 4 | 293 | 335 | perfect-fourth | 6394 | 1166 | 5.26 s | 325.4 ms | 54.4 ms | 0 |
| 70 | 704 | 217 | 288 | 0 | minor-third | 4914 | 963 | 2.13 s | 277.8 ms | 28.8 ms | 0 |
| 71 | 897 | 269 | 375 | 0 | minor-third | 7214 | 1385 | 2.99 s | 397.9 ms | 23.4 ms | 0 |
| 72 | 1000 | 37 | 263 | 98 | golden | 8276 | 1415 | 3.52 s | 505.3 ms | 17.3 ms | 0 |
| 73 | 805 | 82 | 48 | 0 | augmented-fourth | 5980 | 1036 | 3.22 s | 437.9 ms | 31.0 ms | 0 |
| 74 | 917 | 0 | 240 | 454 | perfect-fifth | 9052 | 1498 | 5.05 s | 451.9 ms | 41.5 ms | 0 |
| 75 | 668 | 8 | 403 | 168 | perfect-fifth | 11894 | 1909 | 5.44 s | 327.7 ms | 53.0 ms | 0 |
| 76 | 979 | 9 | 605 | 365 | perfect-fourth | 12595 | 2337 | 6.66 s | 443.2 ms | 40.2 ms | 0 |
| 77 | 489 | 135 | 209 | 41 | perfect-fourth | 5503 | 982 | 1.90 s | 216.3 ms | 15.3 ms | 0 |
| 78 | 223 | 0 | 88 | 57 | major-third | 2076 | 397 | 1.12 s | 108.8 ms | 24.1 ms | 0 |
| 79 | 335 | 23 | 196 | 116 | perfect-fourth | 3739 | 700 | 1.88 s | 141.0 ms | 45.3 ms | 0 |
| 80 | 1000 | 50 | 561 | 389 | perfect-fifth | 11102 | 1892 | 6.80 s | 456.3 ms | 52.9 ms | 0 |
| 81 | 579 | 0 | 33 | 152 | minor-third | 3507 | 617 | 1.75 s | 274.5 ms | 14.7 ms | 0 |
| 82 | 904 | 269 | 534 | 101 | perfect-fifth | 8207 | 1452 | 4.84 s | 362.1 ms | 52.1 ms | 0 |
| 83 | 936 | 285 | 230 | 0 | golden | 6966 | 1166 | 3.78 s | 574.3 ms | 27.5 ms | 0 |
| 84 | 994 | 11 | 245 | 0 | perfect-fifth | 10393 | 1786 | 6.49 s | 562.7 ms | 43.7 ms | 0 |
| 85 | 211 | 65 | 59 | 18 | golden | 1137 | 216 | 617.5 ms | 96.0 ms | 15.4 ms | 0 |
| 86 | 8 | 0 | 3 | 0 | minor-third | 48 | 12 | 28.7 ms | 4.6 ms | 16.6 ms | 0 |
| 87 | 985 | 0 | 586 | 250 | major-third | 10461 | 1993 | 6.71 s | 459.7 ms | 42.6 ms | 0 |
| 88 | 1000 | 100 | 596 | 88 | perfect-fifth | 12077 | 2109 | 8.06 s | 480.8 ms | 79.9 ms | 0 |
| 89 | 786 | 44 | 467 | 190 | augmented-fourth | 6278 | 1142 | 5.52 s | 348.2 ms | 47.5 ms | 0 |
| 90 | 315 | 16 | 118 | 168 | golden | 3017 | 509 | 2.28 s | 148.4 ms | 64.8 ms | 0 |
| 91 | 946 | 13 | 371 | 461 | major-third | 11796 | 2054 | 6.60 s | 449.1 ms | 56.2 ms | 0 |
| 92 | 986 | 89 | 234 | 516 | major-third | 8577 | 1493 | 5.81 s | 462.5 ms | 53.1 ms | 0 |
| 93 | 304 | 10 | 16 | 21 | minor-third | 1499 | 264 | 499.0 ms | 138.8 ms | 12.1 ms | 0 |
| 94 | 289 | 4 | 74 | 0 | minor-third | 1972 | 396 | 847.1 ms | 137.4 ms | 15.4 ms | 0 |
| 95 | 278 | 1 | 10 | 26 | minor-third | 1455 | 260 | 452.3 ms | 125.7 ms | 8.5 ms | 0 |
| 96 | 1000 | 14 | 413 | 492 | augmented-fourth | 8846 | 1478 | 6.31 s | 445.5 ms | 44.3 ms | 0 |
| 97 | 752 | 8 | 49 | 0 | minor-third | 6176 | 1107 | 3.21 s | 404.4 ms | 20.8 ms | 0 |
| 98 | 20 | 0 | 11 | 0 | perfect-fourth | 324 | 55 | 97.6 ms | 8.6 ms | 28.6 ms | 0 |
| 99 | 96 | 2 | 21 | 8 | perfect-fifth | 802 | 133 | 305.9 ms | 46.4 ms | 13.4 ms | 0 |
