# Layout fuzz report

`yarn layout:fuzz --seed 1 --pages 100 --max-blocks 1000` on Apple M4 Max, Node v26.0.0.
Each page is solved, checked by `@layout-synth/layout-verify` at every width, then edited: three edits each
followed by their undo (insert and delete, or on a full page delete and re-insert, and an update and its
restore), each compared byte for byte with the original layout, and one update compared with a full solve.

| | |
|---|---|
| Pages | 100 |
| Blocks | 65541 in all; 8 to 1000 per page; 31 pages with 950 or more, 14 with exactly 1000 |
| Kinds | 7579 headings, 21175 images, 11537 composites; 15 pages without headings |
| Heuristics | augmented-fourth, golden, major-third, minor-third, perfect-fifth, perfect-fourth |
| Widths checked | 2241 per page (320 to 2560 px, every integer, with the device table's image cap), 224100 in all |
| Row instances | 750887 in all; largest layout 3.84 MB |
| **Violations** | **0** |
| **Edit-and-undo identity failures** | **0** of 300 |
| **Edits unequal to a full solve** | **0** of 100 |
| Run time | 1087.27 s (about 330 s of work; the machine slept twice, see Timings) |

## Violations by kind

None.

## Failed edits

None.

## Timings

| | Count | Median | p95 | Max |
|---|---|---|---|---|
| Full solve | 100 | 1.26 s | 4.20 s | 392.49 s |
| Verify (2,241 widths) | 100 | 277.9 ms | 434.5 ms | 666.6 ms |
| Single edit | 700 | 11.9 ms | 33.8 ms | 454.6 ms |

The two full solves over 300 s (pages 91 and 93: 392.49 s and 360.39 s) are wall-clock time across two
system sleeps of 392 s and 362 s recorded by `pmset -g log` during the run (lid closed on battery). Without
them the slowest full solve is 9.50 s (page 92, 986 blocks).

## Pages

| Page | Blocks | Headings | Images | Composites | Heuristic | Instances | KB | Solve | Verify | Edit (median) | Failures |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1000 | 76 | 638 | 286 | perfect-fifth | 24857 | 3838 | 3.81 s | 631.7 ms | 28.4 ms | 0 |
| 1 | 11 | 0 | 0 | 0 | major-third | 41 | 7 | 8.8 ms | 4.6 ms | 4.1 ms | 0 |
| 2 | 213 | 1 | 89 | 102 | major-third | 3066 | 508 | 743.7 ms | 83.4 ms | 14.3 ms | 0 |
| 3 | 331 | 23 | 12 | 0 | augmented-fourth | 1505 | 266 | 238.7 ms | 115.8 ms | 7.5 ms | 0 |
| 4 | 998 | 325 | 576 | 0 | golden | 12820 | 2023 | 1.84 s | 342.7 ms | 8.3 ms | 0 |
| 5 | 511 | 53 | 206 | 0 | golden | 5248 | 866 | 969.1 ms | 203.5 ms | 16.0 ms | 0 |
| 6 | 871 | 44 | 348 | 0 | perfect-fifth | 12117 | 1949 | 1.89 s | 396.7 ms | 13.6 ms | 0 |
| 7 | 792 | 40 | 54 | 191 | perfect-fourth | 4437 | 754 | 1.20 s | 294.1 ms | 12.9 ms | 0 |
| 8 | 1000 | 306 | 58 | 100 | perfect-fifth | 5416 | 891 | 866.6 ms | 352.5 ms | 7.4 ms | 0 |
| 9 | 69 | 7 | 2 | 33 | golden | 475 | 76 | 133.5 ms | 21.6 ms | 11.9 ms | 0 |
| 10 | 152 | 10 | 60 | 15 | golden | 1598 | 266 | 358.7 ms | 59.0 ms | 14.0 ms | 0 |
| 11 | 530 | 29 | 30 | 136 | minor-third | 3646 | 614 | 702.5 ms | 204.5 ms | 12.8 ms | 0 |
| 12 | 952 | 46 | 50 | 105 | perfect-fourth | 5789 | 1008 | 1.00 s | 360.4 ms | 7.0 ms | 0 |
| 13 | 891 | 272 | 361 | 204 | major-third | 9879 | 1678 | 1.47 s | 276.4 ms | 9.5 ms | 0 |
| 14 | 388 | 37 | 142 | 100 | perfect-fifth | 6102 | 962 | 1.09 s | 151.3 ms | 7.2 ms | 0 |
| 15 | 14 | 7 | 3 | 4 | perfect-fourth | 48 | 8 | 13.3 ms | 4.0 ms | 3.1 ms | 0 |
| 16 | 1000 | 45 | 598 | 91 | major-third | 16880 | 2824 | 2.96 s | 384.2 ms | 21.8 ms | 0 |
| 17 | 964 | 0 | 42 | 255 | golden | 7143 | 1209 | 1.78 s | 415.6 ms | 10.7 ms | 0 |
| 18 | 272 | 25 | 16 | 147 | perfect-fifth | 5132 | 890 | 719.2 ms | 119.7 ms | 14.9 ms | 0 |
| 19 | 439 | 13 | 261 | 0 | perfect-fourth | 7989 | 1353 | 1.18 s | 188.3 ms | 13.1 ms | 0 |
| 20 | 998 | 0 | 249 | 103 | perfect-fourth | 8244 | 1474 | 1.73 s | 404.4 ms | 9.5 ms | 0 |
| 21 | 491 | 28 | 149 | 236 | augmented-fourth | 6024 | 967 | 1.65 s | 194.5 ms | 19.9 ms | 0 |
| 22 | 138 | 9 | 30 | 0 | minor-third | 1064 | 180 | 143.0 ms | 46.5 ms | 6.0 ms | 0 |
| 23 | 947 | 92 | 369 | 249 | perfect-fifth | 14618 | 2379 | 3.07 s | 405.3 ms | 16.8 ms | 0 |
| 24 | 1000 | 286 | 618 | 96 | augmented-fourth | 13044 | 2110 | 2.13 s | 336.7 ms | 8.6 ms | 0 |
| 25 | 508 | 29 | 310 | 0 | minor-third | 9150 | 1502 | 1.26 s | 224.9 ms | 10.5 ms | 0 |
| 26 | 621 | 9 | 367 | 61 | minor-third | 10255 | 1730 | 1.95 s | 251.8 ms | 16.5 ms | 0 |
| 27 | 908 | 94 | 47 | 214 | major-third | 4696 | 816 | 1.15 s | 324.5 ms | 13.0 ms | 0 |
| 28 | 963 | 48 | 565 | 93 | perfect-fourth | 15444 | 2629 | 2.96 s | 379.0 ms | 19.6 ms | 0 |
| 29 | 457 | 3 | 22 | 112 | minor-third | 2477 | 441 | 611.5 ms | 168.0 ms | 10.3 ms | 0 |
| 30 | 115 | 6 | 7 | 59 | perfect-fourth | 694 | 114 | 264.3 ms | 38.8 ms | 15.0 ms | 0 |
| 31 | 333 | 0 | 133 | 91 | perfect-fifth | 6278 | 1001 | 1.22 s | 147.8 ms | 15.0 ms | 0 |
| 32 | 1000 | 112 | 246 | 0 | perfect-fifth | 8122 | 1362 | 1.36 s | 410.8 ms | 9.5 ms | 0 |
| 33 | 193 | 11 | 68 | 23 | major-third | 2756 | 442 | 348.2 ms | 76.0 ms | 9.9 ms | 0 |
| 34 | 844 | 0 | 43 | 208 | perfect-fourth | 4897 | 874 | 1.28 s | 326.9 ms | 13.8 ms | 0 |
| 35 | 267 | 82 | 59 | 33 | major-third | 2033 | 343 | 292.6 ms | 96.1 ms | 5.0 ms | 0 |
| 36 | 976 | 52 | 416 | 469 | augmented-fourth | 14132 | 2241 | 4.20 s | 402.9 ms | 27.5 ms | 0 |
| 37 | 992 | 107 | 403 | 242 | minor-third | 11072 | 1913 | 2.50 s | 367.5 ms | 16.9 ms | 0 |
| 38 | 987 | 0 | 380 | 0 | major-third | 11925 | 2054 | 1.70 s | 429.2 ms | 9.6 ms | 0 |
| 39 | 602 | 164 | 163 | 146 | perfect-fifth | 6882 | 1139 | 991.3 ms | 225.5 ms | 13.0 ms | 0 |
| 40 | 1000 | 45 | 57 | 469 | perfect-fifth | 10771 | 1796 | 3.06 s | 434.5 ms | 18.0 ms | 0 |
| 41 | 861 | 37 | 322 | 229 | perfect-fourth | 9981 | 1728 | 2.58 s | 333.4 ms | 16.7 ms | 0 |
| 42 | 472 | 17 | 28 | 0 | perfect-fifth | 2248 | 413 | 377.8 ms | 190.4 ms | 6.1 ms | 0 |
| 43 | 990 | 296 | 42 | 0 | minor-third | 3854 | 661 | 613.4 ms | 338.8 ms | 6.8 ms | 0 |
| 44 | 999 | 0 | 58 | 0 | perfect-fifth | 4737 | 885 | 955.8 ms | 418.4 ms | 9.4 ms | 0 |
| 45 | 856 | 8 | 498 | 0 | perfect-fifth | 19436 | 3044 | 2.64 s | 403.5 ms | 19.9 ms | 0 |
| 46 | 285 | 10 | 75 | 26 | major-third | 2443 | 420 | 403.7 ms | 109.9 ms | 12.7 ms | 0 |
| 47 | 942 | 259 | 585 | 98 | perfect-fourth | 13658 | 2347 | 1.75 s | 296.0 ms | 10.9 ms | 0 |
| 48 | 1000 | 307 | 396 | 250 | minor-third | 11512 | 1961 | 1.55 s | 323.4 ms | 9.5 ms | 0 |
| 49 | 584 | 194 | 239 | 136 | augmented-fourth | 7256 | 1141 | 885.1 ms | 206.1 ms | 11.1 ms | 0 |
| 50 | 175 | 46 | 106 | 23 | minor-third | 2504 | 426 | 287.3 ms | 55.6 ms | 5.6 ms | 0 |
| 51 | 152 | 21 | 8 | 65 | golden | 1086 | 177 | 308.3 ms | 54.3 ms | 6.3 ms | 0 |
| 52 | 1000 | 294 | 427 | 101 | perfect-fourth | 11125 | 1942 | 1.61 s | 330.0 ms | 15.3 ms | 0 |
| 53 | 811 | 252 | 39 | 410 | augmented-fourth | 5548 | 876 | 1.30 s | 266.2 ms | 20.0 ms | 0 |
| 54 | 625 | 29 | 272 | 69 | minor-third | 6500 | 1165 | 1.41 s | 232.4 ms | 14.7 ms | 0 |
| 55 | 888 | 259 | 539 | 90 | perfect-fourth | 11602 | 2031 | 1.58 s | 278.5 ms | 13.4 ms | 0 |
| 56 | 1000 | 92 | 54 | 102 | perfect-fifth | 6251 | 1060 | 1.04 s | 420.0 ms | 8.5 ms | 0 |
| 57 | 973 | 58 | 563 | 352 | minor-third | 16638 | 2778 | 3.19 s | 356.1 ms | 17.2 ms | 0 |
| 58 | 628 | 65 | 255 | 152 | augmented-fourth | 7894 | 1259 | 1.75 s | 256.1 ms | 13.7 ms | 0 |
| 59 | 644 | 202 | 150 | 160 | golden | 4174 | 698 | 918.5 ms | 210.6 ms | 9.4 ms | 0 |
| 60 | 987 | 52 | 208 | 516 | golden | 11478 | 1879 | 3.68 s | 400.9 ms | 22.1 ms | 0 |
| 61 | 232 | 1 | 11 | 0 | perfect-fifth | 979 | 175 | 176.2 ms | 83.0 ms | 7.0 ms | 0 |
| 62 | 449 | 133 | 181 | 116 | perfect-fifth | 8862 | 1355 | 870.9 ms | 178.1 ms | 11.2 ms | 0 |
| 63 | 884 | 49 | 32 | 228 | augmented-fourth | 5060 | 862 | 1.45 s | 352.9 ms | 11.5 ms | 0 |
| 64 | 1000 | 92 | 615 | 238 | perfect-fifth | 23977 | 3779 | 3.85 s | 420.4 ms | 16.8 ms | 0 |
| 65 | 201 | 11 | 48 | 39 | golden | 1818 | 297 | 397.2 ms | 75.5 ms | 10.7 ms | 0 |
| 66 | 827 | 0 | 215 | 178 | minor-third | 7337 | 1304 | 1.77 s | 334.9 ms | 13.3 ms | 0 |
| 67 | 257 | 0 | 156 | 64 | augmented-fourth | 4176 | 672 | 997.5 ms | 97.8 ms | 29.1 ms | 0 |
| 68 | 977 | 9 | 258 | 83 | major-third | 7850 | 1441 | 1.58 s | 403.9 ms | 11.3 ms | 0 |
| 69 | 698 | 81 | 178 | 71 | perfect-fifth | 6943 | 1120 | 1.21 s | 287.3 ms | 9.0 ms | 0 |
| 70 | 704 | 9 | 420 | 275 | golden | 12085 | 1977 | 3.26 s | 277.3 ms | 22.7 ms | 0 |
| 71 | 897 | 9 | 538 | 0 | minor-third | 14329 | 2469 | 2.27 s | 354.3 ms | 19.5 ms | 0 |
| 72 | 1000 | 0 | 413 | 88 | major-third | 11323 | 2010 | 2.27 s | 406.9 ms | 14.4 ms | 0 |
| 73 | 805 | 79 | 321 | 198 | augmented-fourth | 10192 | 1635 | 2.29 s | 317.8 ms | 11.9 ms | 0 |
| 74 | 917 | 258 | 43 | 0 | minor-third | 3809 | 649 | 504.7 ms | 264.9 ms | 7.9 ms | 0 |
| 75 | 668 | 203 | 158 | 75 | augmented-fourth | 5219 | 853 | 775.6 ms | 238.4 ms | 8.2 ms | 0 |
| 76 | 979 | 49 | 249 | 96 | minor-third | 8086 | 1439 | 1.47 s | 378.6 ms | 8.9 ms | 0 |
| 77 | 489 | 31 | 295 | 33 | augmented-fourth | 7845 | 1262 | 1.46 s | 203.4 ms | 12.9 ms | 0 |
| 78 | 223 | 9 | 48 | 0 | major-third | 2180 | 358 | 230.5 ms | 82.3 ms | 5.0 ms | 0 |
| 79 | 335 | 16 | 78 | 74 | golden | 3035 | 512 | 757.1 ms | 127.8 ms | 11.7 ms | 0 |
| 80 | 1000 | 293 | 259 | 91 | perfect-fourth | 7920 | 1375 | 1.16 s | 324.7 ms | 11.8 ms | 0 |
| 81 | 579 | 3 | 24 | 133 | minor-third | 2945 | 526 | 769.1 ms | 221.7 ms | 9.3 ms | 0 |
| 82 | 904 | 262 | 545 | 0 | perfect-fifth | 18984 | 2942 | 1.75 s | 339.6 ms | 25.6 ms | 0 |
| 83 | 936 | 0 | 542 | 236 | perfect-fifth | 21393 | 3345 | 4.46 s | 414.5 ms | 35.1 ms | 0 |
| 84 | 994 | 294 | 249 | 125 | augmented-fourth | 7523 | 1219 | 1.37 s | 339.6 ms | 10.0 ms | 0 |
| 85 | 211 | 0 | 146 | 0 | minor-third | 4348 | 723 | 613.2 ms | 83.2 ms | 12.6 ms | 0 |
| 86 | 8 | 0 | 4 | 0 | golden | 37 | 9 | 16.8 ms | 3.5 ms | 9.0 ms | 0 |
| 87 | 985 | 51 | 45 | 0 | major-third | 4342 | 773 | 698.7 ms | 334.2 ms | 6.5 ms | 0 |
| 88 | 1000 | 297 | 390 | 0 | perfect-fifth | 13760 | 2163 | 1.58 s | 367.8 ms | 10.5 ms | 0 |
| 89 | 786 | 90 | 195 | 405 | perfect-fourth | 7652 | 1298 | 2.25 s | 277.9 ms | 11.1 ms | 0 |
| 90 | 315 | 0 | 125 | 81 | perfect-fifth | 6242 | 983 | 1.21 s | 216.4 ms | 15.0 ms | 0 |
| 91 | 946 | 13 | 241 | 224 | augmented-fourth | 10170 | 1649 | 392.49 s | 414.8 ms | 20.9 ms | 0 |
| 92 | 986 | 47 | 389 | 495 | perfect-fifth | 18955 | 3074 | 9.50 s | 666.6 ms | 73.4 ms | 0 |
| 93 | 304 | 1 | 78 | 0 | perfect-fourth | 2453 | 448 | 360.39 s | 119.6 ms | 9.2 ms | 0 |
| 94 | 289 | 2 | 13 | 68 | minor-third | 1582 | 271 | 353.2 ms | 102.9 ms | 7.7 ms | 0 |
| 95 | 278 | 3 | 68 | 62 | minor-third | 2334 | 410 | 519.8 ms | 104.3 ms | 6.7 ms | 0 |
| 96 | 1000 | 115 | 242 | 240 | major-third | 8297 | 1437 | 2.38 s | 597.3 ms | 41.0 ms | 0 |
| 97 | 752 | 5 | 219 | 63 | augmented-fourth | 7238 | 1211 | 2.38 s | 521.4 ms | 19.8 ms | 0 |
| 98 | 20 | 0 | 0 | 6 | major-third | 105 | 17 | 39.3 ms | 10.9 ms | 6.9 ms | 0 |
| 99 | 96 | 30 | 33 | 0 | major-third | 811 | 147 | 143.5 ms | 43.2 ms | 9.4 ms | 0 |
