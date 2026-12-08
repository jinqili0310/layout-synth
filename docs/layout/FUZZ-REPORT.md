# Layout fuzz report

`yarn layout:fuzz --seed 1 --pages 100 --max-blocks 1000` on Apple M4 Max, Node v26.0.0.
Each page is solved, checked by `@layout-synth/layout-verify` at every width, then edited: three edits each
followed by their undo (insert and delete, or on a full page delete and re-insert, and an update and its
restore), each compared byte for byte with the original layout, and one update compared with a full solve.

| | |
|---|---|
| Pages | 100 |
| Blocks | 65541 in all; 8 to 1000 per page; 31 pages with 950 or more, 14 with exactly 1000 |
| Kinds | 6285 headings, 21671 images, 13523 composites; 30 pages without headings |
| Heuristics | augmented-fourth, golden, major-third, minor-third, perfect-fifth, perfect-fourth |
| Widths checked | 2241 per page (320 to 2560 px, every integer, with the device table's image cap), 224100 in all |
| Row instances | 576265 in all; largest layout 2.34 MB |
| **Violations** | **0** |
| **Edit-and-undo identity failures** | **0** of 300 |
| **Edits unequal to a full solve** | **0** of 100 |
| Run time | 723.38 s |

## Violations by kind

None.

## Failed edits

None.

## Timings

| | Count | Median | p95 | Max |
|---|---|---|---|---|
| Full solve | 100 | 3.06 s | 7.51 s | 9.89 s |
| Verify (2,241 widths) | 100 | 351.6 ms | 522.0 ms | 582.8 ms |
| Single edit | 700 | 26.8 ms | 61.6 ms | 227.8 ms |

## Pages

| Page | Blocks | Headings | Images | Composites | Heuristic | Instances | KB | Solve | Verify | Edit (median) | Failures |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1000 | 298 | 620 | 82 | augmented-fourth | 7258 | 1345 | 4.57 s | 522.0 ms | 40.4 ms | 0 |
| 1 | 11 | 0 | 6 | 2 | perfect-fourth | 100 | 18 | 64.3 ms | 6.0 ms | 32.4 ms | 0 |
| 2 | 213 | 12 | 15 | 24 | minor-third | 1138 | 201 | 349.9 ms | 98.8 ms | 10.3 ms | 0 |
| 3 | 331 | 0 | 18 | 176 | major-third | 2277 | 379 | 1.58 s | 152.2 ms | 17.2 ms | 0 |
| 4 | 998 | 300 | 242 | 0 | perfect-fifth | 7111 | 1206 | 2.36 s | 456.0 ms | 14.0 ms | 0 |
| 5 | 511 | 52 | 225 | 234 | perfect-fourth | 5246 | 936 | 2.99 s | 224.5 ms | 32.4 ms | 0 |
| 6 | 871 | 38 | 502 | 331 | perfect-fourth | 10259 | 1853 | 7.28 s | 384.6 ms | 31.6 ms | 0 |
| 7 | 792 | 0 | 467 | 210 | major-third | 8352 | 1580 | 5.38 s | 405.0 ms | 42.9 ms | 0 |
| 8 | 1000 | 0 | 616 | 230 | augmented-fourth | 10843 | 1891 | 9.89 s | 479.9 ms | 61.6 ms | 0 |
| 9 | 69 | 0 | 32 | 0 | perfect-fourth | 623 | 124 | 291.8 ms | 31.1 ms | 29.0 ms | 0 |
| 10 | 152 | 13 | 10 | 0 | augmented-fourth | 773 | 137 | 186.0 ms | 69.5 ms | 5.8 ms | 0 |
| 11 | 530 | 0 | 312 | 52 | major-third | 5070 | 1021 | 3.51 s | 240.3 ms | 34.1 ms | 0 |
| 12 | 952 | 0 | 57 | 251 | major-third | 5623 | 965 | 2.80 s | 465.0 ms | 15.4 ms | 0 |
| 13 | 891 | 39 | 227 | 238 | perfect-fifth | 8579 | 1435 | 4.42 s | 447.4 ms | 20.3 ms | 0 |
| 14 | 388 | 44 | 21 | 0 | augmented-fourth | 2874 | 477 | 1.80 s | 206.5 ms | 28.8 ms | 0 |
| 15 | 14 | 0 | 5 | 0 | perfect-fifth | 119 | 21 | 55.3 ms | 6.6 ms | 21.3 ms | 0 |
| 16 | 1000 | 316 | 56 | 487 | major-third | 5017 | 802 | 2.21 s | 385.8 ms | 18.2 ms | 0 |
| 17 | 964 | 0 | 44 | 0 | golden | 4579 | 851 | 1.43 s | 488.5 ms | 8.9 ms | 0 |
| 18 | 272 | 7 | 20 | 64 | augmented-fourth | 2303 | 383 | 1.58 s | 142.4 ms | 44.4 ms | 0 |
| 19 | 439 | 133 | 24 | 96 | minor-third | 1902 | 317 | 867.9 ms | 184.2 ms | 5.5 ms | 0 |
| 20 | 998 | 9 | 43 | 96 | golden | 5651 | 978 | 2.84 s | 563.0 ms | 22.6 ms | 0 |
| 21 | 491 | 25 | 126 | 57 | major-third | 4559 | 827 | 2.59 s | 260.0 ms | 46.8 ms | 0 |
| 22 | 138 | 0 | 28 | 44 | major-third | 982 | 172 | 523.5 ms | 60.3 ms | 16.8 ms | 0 |
| 23 | 947 | 86 | 211 | 0 | perfect-fourth | 9298 | 1625 | 4.85 s | 516.6 ms | 49.6 ms | 0 |
| 24 | 1000 | 334 | 236 | 0 | perfect-fifth | 7831 | 1331 | 3.24 s | 501.3 ms | 9.8 ms | 0 |
| 25 | 508 | 151 | 301 | 56 | perfect-fourth | 4924 | 968 | 2.14 s | 195.0 ms | 12.8 ms | 0 |
| 26 | 621 | 158 | 27 | 166 | major-third | 3047 | 510 | 1.29 s | 250.8 ms | 12.6 ms | 0 |
| 27 | 908 | 0 | 218 | 99 | perfect-fourth | 6803 | 1261 | 3.75 s | 464.7 ms | 27.7 ms | 0 |
| 28 | 963 | 100 | 365 | 498 | major-third | 7123 | 1353 | 5.53 s | 428.2 ms | 36.8 ms | 0 |
| 29 | 457 | 0 | 185 | 0 | major-third | 4131 | 785 | 1.97 s | 214.4 ms | 26.8 ms | 0 |
| 30 | 115 | 0 | 9 | 55 | augmented-fourth | 886 | 144 | 482.9 ms | 55.7 ms | 19.7 ms | 0 |
| 31 | 333 | 38 | 77 | 35 | golden | 3086 | 512 | 1.74 s | 167.2 ms | 37.9 ms | 0 |
| 32 | 1000 | 48 | 57 | 101 | perfect-fourth | 7806 | 1294 | 4.65 s | 582.8 ms | 35.7 ms | 0 |
| 33 | 193 | 18 | 8 | 0 | perfect-fourth | 949 | 176 | 301.0 ms | 86.5 ms | 6.5 ms | 0 |
| 34 | 844 | 0 | 216 | 77 | golden | 6635 | 1150 | 4.07 s | 456.9 ms | 22.0 ms | 0 |
| 35 | 267 | 0 | 105 | 0 | perfect-fifth | 3655 | 602 | 1.35 s | 140.5 ms | 23.5 ms | 0 |
| 36 | 976 | 52 | 389 | 240 | perfect-fourth | 11875 | 2074 | 6.09 s | 494.0 ms | 35.8 ms | 0 |
| 37 | 992 | 61 | 583 | 348 | augmented-fourth | 10660 | 1802 | 6.39 s | 423.2 ms | 36.5 ms | 0 |
| 38 | 987 | 106 | 390 | 102 | golden | 8278 | 1445 | 5.05 s | 475.1 ms | 32.0 ms | 0 |
| 39 | 602 | 23 | 374 | 57 | perfect-fifth | 7875 | 1350 | 5.18 s | 288.2 ms | 48.8 ms | 0 |
| 40 | 1000 | 0 | 629 | 233 | perfect-fourth | 12322 | 2303 | 9.01 s | 473.8 ms | 48.8 ms | 0 |
| 41 | 861 | 80 | 350 | 89 | perfect-fourth | 7937 | 1518 | 4.24 s | 445.6 ms | 26.1 ms | 0 |
| 42 | 472 | 0 | 112 | 250 | perfect-fourth | 4658 | 797 | 3.13 s | 234.4 ms | 30.9 ms | 0 |
| 43 | 990 | 0 | 46 | 89 | perfect-fifth | 5317 | 918 | 2.44 s | 481.6 ms | 15.9 ms | 0 |
| 44 | 999 | 0 | 404 | 280 | golden | 10965 | 1884 | 8.69 s | 513.3 ms | 65.0 ms | 0 |
| 45 | 856 | 262 | 339 | 216 | minor-third | 7513 | 1384 | 3.97 s | 351.6 ms | 32.4 ms | 0 |
| 46 | 285 | 2 | 13 | 61 | perfect-fourth | 1523 | 267 | 595.8 ms | 125.1 ms | 12.2 ms | 0 |
| 47 | 942 | 257 | 586 | 99 | perfect-fifth | 9768 | 1690 | 4.40 s | 378.0 ms | 31.1 ms | 0 |
| 48 | 1000 | 112 | 49 | 0 | perfect-fifth | 4653 | 843 | 1.13 s | 475.4 ms | 13.7 ms | 0 |
| 49 | 584 | 64 | 354 | 139 | augmented-fourth | 7087 | 1179 | 3.97 s | 256.2 ms | 48.0 ms | 0 |
| 50 | 175 | 55 | 48 | 39 | perfect-fifth | 1801 | 283 | 505.0 ms | 79.3 ms | 15.9 ms | 0 |
| 51 | 152 | 0 | 10 | 72 | augmented-fourth | 953 | 158 | 521.7 ms | 64.0 ms | 19.1 ms | 0 |
| 52 | 1000 | 100 | 240 | 504 | augmented-fourth | 7670 | 1254 | 5.42 s | 478.6 ms | 38.0 ms | 0 |
| 53 | 811 | 0 | 496 | 70 | perfect-fifth | 13158 | 2165 | 7.17 s | 400.7 ms | 58.1 ms | 0 |
| 54 | 625 | 66 | 385 | 0 | perfect-fourth | 6466 | 1314 | 3.60 s | 277.6 ms | 36.3 ms | 0 |
| 55 | 888 | 270 | 49 | 0 | perfect-fifth | 4109 | 673 | 1.07 s | 397.2 ms | 8.9 ms | 0 |
| 56 | 1000 | 0 | 265 | 232 | augmented-fourth | 9308 | 1578 | 7.51 s | 542.1 ms | 46.5 ms | 0 |
| 57 | 973 | 255 | 56 | 112 | perfect-fourth | 4397 | 782 | 1.72 s | 420.6 ms | 16.6 ms | 0 |
| 58 | 628 | 60 | 34 | 160 | augmented-fourth | 3905 | 677 | 2.77 s | 322.6 ms | 20.0 ms | 0 |
| 59 | 644 | 12 | 31 | 142 | perfect-fifth | 3869 | 667 | 1.50 s | 316.0 ms | 17.9 ms | 0 |
| 60 | 987 | 9 | 401 | 237 | major-third | 8442 | 1615 | 5.50 s | 459.3 ms | 28.7 ms | 0 |
| 61 | 232 | 0 | 10 | 0 | minor-third | 1843 | 313 | 1.05 s | 128.4 ms | 28.9 ms | 0 |
| 62 | 449 | 26 | 22 | 223 | perfect-fifth | 2995 | 473 | 2.33 s | 214.4 ms | 22.0 ms | 0 |
| 63 | 884 | 0 | 227 | 204 | major-third | 8534 | 1537 | 5.62 s | 457.1 ms | 32.4 ms | 0 |
| 64 | 1000 | 283 | 610 | 107 | augmented-fourth | 8553 | 1513 | 5.74 s | 399.4 ms | 28.6 ms | 0 |
| 65 | 201 | 3 | 80 | 0 | major-third | 1817 | 338 | 794.8 ms | 94.8 ms | 18.8 ms | 0 |
| 66 | 827 | 7 | 295 | 444 | golden | 8291 | 1349 | 4.81 s | 365.2 ms | 43.5 ms | 0 |
| 67 | 257 | 90 | 46 | 0 | golden | 1664 | 279 | 611.8 ms | 105.9 ms | 33.9 ms | 0 |
| 68 | 977 | 46 | 378 | 499 | minor-third | 8370 | 1552 | 5.44 s | 417.1 ms | 32.3 ms | 0 |
| 69 | 698 | 4 | 293 | 335 | perfect-fourth | 6394 | 1166 | 5.22 s | 323.6 ms | 44.9 ms | 0 |
| 70 | 704 | 217 | 288 | 0 | minor-third | 4914 | 963 | 2.16 s | 279.9 ms | 10.4 ms | 0 |
| 71 | 897 | 269 | 375 | 0 | minor-third | 7214 | 1385 | 3.06 s | 381.8 ms | 20.6 ms | 0 |
| 72 | 1000 | 37 | 263 | 98 | golden | 8276 | 1415 | 3.51 s | 501.1 ms | 17.4 ms | 0 |
| 73 | 805 | 82 | 48 | 0 | augmented-fourth | 5980 | 1036 | 3.18 s | 456.1 ms | 31.5 ms | 0 |
| 74 | 917 | 0 | 240 | 454 | perfect-fifth | 9052 | 1498 | 5.11 s | 446.1 ms | 27.5 ms | 0 |
| 75 | 668 | 8 | 403 | 168 | perfect-fifth | 11894 | 1909 | 5.42 s | 321.2 ms | 52.5 ms | 0 |
| 76 | 979 | 9 | 605 | 365 | perfect-fourth | 12595 | 2337 | 6.79 s | 420.3 ms | 42.0 ms | 0 |
| 77 | 489 | 135 | 209 | 41 | perfect-fourth | 5503 | 982 | 1.95 s | 217.2 ms | 15.3 ms | 0 |
| 78 | 223 | 0 | 88 | 57 | major-third | 2076 | 397 | 1.12 s | 105.6 ms | 28.4 ms | 0 |
| 79 | 335 | 23 | 196 | 116 | perfect-fourth | 3739 | 700 | 1.95 s | 139.3 ms | 21.0 ms | 0 |
| 80 | 1000 | 50 | 561 | 389 | perfect-fifth | 11102 | 1892 | 6.90 s | 448.4 ms | 39.7 ms | 0 |
| 81 | 579 | 0 | 33 | 152 | minor-third | 3507 | 617 | 1.73 s | 273.3 ms | 20.1 ms | 0 |
| 82 | 904 | 269 | 534 | 101 | perfect-fifth | 8207 | 1452 | 4.89 s | 349.5 ms | 44.6 ms | 0 |
| 83 | 936 | 285 | 230 | 0 | golden | 6966 | 1166 | 3.39 s | 444.9 ms | 36.9 ms | 0 |
| 84 | 994 | 11 | 245 | 0 | perfect-fifth | 10393 | 1786 | 6.18 s | 542.4 ms | 31.8 ms | 0 |
| 85 | 211 | 65 | 59 | 18 | golden | 1137 | 216 | 584.8 ms | 91.1 ms | 17.7 ms | 0 |
| 86 | 8 | 0 | 3 | 0 | minor-third | 48 | 12 | 27.5 ms | 4.4 ms | 16.3 ms | 0 |
| 87 | 985 | 0 | 586 | 250 | major-third | 10461 | 1993 | 6.54 s | 420.8 ms | 36.2 ms | 0 |
| 88 | 1000 | 100 | 596 | 88 | perfect-fifth | 12077 | 2109 | 8.01 s | 466.4 ms | 43.3 ms | 0 |
| 89 | 786 | 44 | 467 | 190 | augmented-fourth | 6278 | 1142 | 5.50 s | 341.3 ms | 54.7 ms | 0 |
| 90 | 315 | 16 | 118 | 168 | golden | 3017 | 509 | 2.23 s | 146.5 ms | 52.4 ms | 0 |
| 91 | 946 | 13 | 371 | 461 | major-third | 11796 | 2054 | 6.39 s | 450.3 ms | 51.4 ms | 0 |
| 92 | 986 | 89 | 234 | 516 | major-third | 8577 | 1493 | 6.03 s | 467.2 ms | 44.7 ms | 0 |
| 93 | 304 | 10 | 16 | 21 | minor-third | 1499 | 264 | 505.2 ms | 137.9 ms | 6.8 ms | 0 |
| 94 | 289 | 4 | 74 | 0 | minor-third | 1972 | 396 | 877.2 ms | 136.7 ms | 15.0 ms | 0 |
| 95 | 278 | 1 | 10 | 26 | minor-third | 1455 | 260 | 468.3 ms | 130.4 ms | 6.1 ms | 0 |
| 96 | 1000 | 14 | 413 | 492 | augmented-fourth | 8846 | 1478 | 6.51 s | 446.2 ms | 34.6 ms | 0 |
| 97 | 752 | 8 | 49 | 0 | minor-third | 6176 | 1107 | 3.20 s | 401.8 ms | 21.4 ms | 0 |
| 98 | 20 | 0 | 11 | 0 | perfect-fourth | 324 | 55 | 98.2 ms | 8.8 ms | 20.9 ms | 0 |
| 99 | 96 | 2 | 21 | 8 | perfect-fifth | 802 | 133 | 302.0 ms | 45.6 ms | 10.8 ms | 0 |
