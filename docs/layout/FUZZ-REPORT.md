# Layout fuzz report

`yarn layout:fuzz --seed 1 --pages 100 --max-blocks 1000` on Apple M4 Max, Node v26.0.0.
Each page is solved, checked by `@layout-synth/layout-verify` at every width, then edited: three edits each
followed by their undo (insert and delete, or on a full page delete and re-insert, and an update and its
restore), each compared byte for byte with the original layout, and one update compared with a full solve.

| | |
|---|---|
| Pages | 100 |
| Blocks | 65541 in all; 8 to 1000 per page; 31 pages with 950 or more, 14 with exactly 1000 |
| Kinds | 7531 headings, 20966 images; 14 pages without headings |
| Heuristics | augmented-fourth, golden, major-third, minor-third, perfect-fifth, perfect-fourth |
| Widths checked | 2241 per page (320 to 2560 px, every integer, with the device table's image cap), 224100 in all |
| Row instances | 680935 in all; largest layout 3.38 MB |
| **Violations** | **0** |
| **Edit-and-undo identity failures** | **0** of 300 |
| **Edits unequal to a full solve** | **0** of 100 |
| Run time | 298.02 s |

## Violations by kind

None.

## Failed edits

None.

## Timings

| | Count | Median | p95 | Max |
|---|---|---|---|---|
| Full solve | 100 | 957.3 ms | 3.34 s | 4.26 s |
| Verify (2,241 widths) | 100 | 342.9 ms | 561.2 ms | 700.3 ms |
| Single edit | 700 | 10.6 ms | 27.9 ms | 270.3 ms |

## Pages

| Page | Blocks | Headings | Images | Heuristic | Instances | KB | Solve | Verify | Edit (median) | Failures |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1000 | 104 | 598 | perfect-fifth | 20204 | 3144 | 3.56 s | 700.3 ms | 24.4 ms | 0 |
| 1 | 11 | 0 | 0 | major-third | 41 | 7 | 12.1 ms | 7.0 ms | 5.6 ms | 0 |
| 2 | 213 | 1 | 73 | major-third | 1969 | 354 | 422.6 ms | 109.6 ms | 9.5 ms | 0 |
| 3 | 331 | 19 | 15 | augmented-fourth | 1591 | 282 | 355.5 ms | 147.0 ms | 7.1 ms | 0 |
| 4 | 998 | 322 | 579 | golden | 12689 | 2014 | 2.50 s | 471.0 ms | 9.8 ms | 0 |
| 5 | 511 | 55 | 209 | golden | 5801 | 943 | 1.37 s | 262.0 ms | 9.7 ms | 0 |
| 6 | 871 | 42 | 346 | perfect-fifth | 12065 | 1941 | 2.35 s | 553.0 ms | 12.1 ms | 0 |
| 7 | 792 | 36 | 37 | perfect-fourth | 3664 | 654 | 678.2 ms | 377.3 ms | 8.0 ms | 0 |
| 8 | 1000 | 315 | 42 | perfect-fifth | 3841 | 661 | 957.3 ms | 383.7 ms | 9.8 ms | 0 |
| 9 | 69 | 7 | 5 | golden | 341 | 62 | 53.9 ms | 27.6 ms | 7.2 ms | 0 |
| 10 | 152 | 15 | 62 | golden | 1432 | 237 | 330.5 ms | 59.0 ms | 6.7 ms | 0 |
| 11 | 530 | 33 | 30 | minor-third | 2301 | 424 | 438.0 ms | 221.8 ms | 8.3 ms | 0 |
| 12 | 952 | 57 | 53 | perfect-fourth | 4190 | 798 | 1.04 s | 415.8 ms | 11.1 ms | 0 |
| 13 | 891 | 251 | 354 | major-third | 9359 | 1617 | 1.43 s | 388.9 ms | 11.7 ms | 0 |
| 14 | 388 | 37 | 162 | perfect-fifth | 5660 | 892 | 951.3 ms | 213.4 ms | 6.5 ms | 0 |
| 15 | 14 | 4 | 3 | perfect-fourth | 46 | 10 | 16.7 ms | 4.9 ms | 7.0 ms | 0 |
| 16 | 1000 | 57 | 590 | major-third | 14757 | 2600 | 3.26 s | 545.5 ms | 18.3 ms | 0 |
| 17 | 964 | 0 | 50 | golden | 4433 | 822 | 926.1 ms | 460.7 ms | 10.0 ms | 0 |
| 18 | 272 | 26 | 17 | perfect-fifth | 1218 | 207 | 253.2 ms | 110.9 ms | 8.2 ms | 0 |
| 19 | 439 | 13 | 264 | perfect-fourth | 8236 | 1385 | 1.58 s | 281.9 ms | 24.0 ms | 0 |
| 20 | 998 | 0 | 245 | perfect-fourth | 8592 | 1527 | 1.97 s | 667.0 ms | 11.6 ms | 0 |
| 21 | 491 | 16 | 115 | augmented-fourth | 3929 | 675 | 861.3 ms | 234.3 ms | 11.4 ms | 0 |
| 22 | 138 | 11 | 25 | minor-third | 803 | 153 | 182.0 ms | 64.3 ms | 7.6 ms | 0 |
| 23 | 947 | 79 | 354 | perfect-fifth | 13846 | 2215 | 2.31 s | 479.4 ms | 20.6 ms | 0 |
| 24 | 1000 | 304 | 607 | augmented-fourth | 13547 | 2186 | 2.49 s | 411.1 ms | 18.9 ms | 0 |
| 25 | 508 | 29 | 308 | minor-third | 9073 | 1490 | 1.58 s | 261.5 ms | 15.0 ms | 0 |
| 26 | 621 | 5 | 381 | minor-third | 9495 | 1647 | 2.02 s | 269.3 ms | 16.6 ms | 0 |
| 27 | 908 | 105 | 53 | major-third | 3848 | 699 | 740.5 ms | 390.7 ms | 9.1 ms | 0 |
| 28 | 963 | 36 | 571 | perfect-fourth | 16044 | 2705 | 4.26 s | 486.4 ms | 12.3 ms | 0 |
| 29 | 457 | 5 | 32 | minor-third | 1970 | 385 | 418.9 ms | 195.0 ms | 7.4 ms | 0 |
| 30 | 115 | 13 | 3 | perfect-fourth | 543 | 89 | 96.7 ms | 42.1 ms | 5.8 ms | 0 |
| 31 | 333 | 0 | 151 | perfect-fifth | 6120 | 956 | 923.2 ms | 167.2 ms | 10.3 ms | 0 |
| 32 | 1000 | 111 | 241 | perfect-fifth | 8159 | 1362 | 1.59 s | 450.3 ms | 10.6 ms | 0 |
| 33 | 193 | 9 | 69 | major-third | 1896 | 329 | 338.1 ms | 81.8 ms | 14.1 ms | 0 |
| 34 | 844 | 0 | 49 | perfect-fourth | 3914 | 721 | 766.9 ms | 377.0 ms | 8.4 ms | 0 |
| 35 | 267 | 76 | 70 | major-third | 2112 | 360 | 317.2 ms | 133.2 ms | 9.0 ms | 0 |
| 36 | 976 | 44 | 399 | augmented-fourth | 11633 | 1904 | 2.66 s | 458.9 ms | 12.9 ms | 0 |
| 37 | 992 | 80 | 383 | minor-third | 11551 | 2005 | 1.99 s | 458.6 ms | 12.7 ms | 0 |
| 38 | 987 | 0 | 375 | major-third | 11975 | 2060 | 2.06 s | 496.2 ms | 11.9 ms | 0 |
| 39 | 602 | 183 | 142 | perfect-fifth | 5329 | 870 | 674.7 ms | 250.0 ms | 7.9 ms | 0 |
| 40 | 1000 | 52 | 42 | perfect-fifth | 4511 | 822 | 923.9 ms | 440.7 ms | 8.7 ms | 0 |
| 41 | 861 | 48 | 344 | perfect-fourth | 9387 | 1678 | 1.93 s | 366.3 ms | 16.7 ms | 0 |
| 42 | 472 | 19 | 30 | perfect-fifth | 2195 | 401 | 531.0 ms | 219.0 ms | 7.6 ms | 0 |
| 43 | 990 | 293 | 43 | minor-third | 3859 | 663 | 760.3 ms | 350.8 ms | 8.5 ms | 0 |
| 44 | 999 | 0 | 58 | perfect-fifth | 4737 | 885 | 1.13 s | 467.1 ms | 11.2 ms | 0 |
| 45 | 856 | 7 | 509 | perfect-fifth | 19434 | 3035 | 3.33 s | 455.2 ms | 24.2 ms | 0 |
| 46 | 285 | 16 | 70 | major-third | 2273 | 408 | 363.0 ms | 123.8 ms | 6.9 ms | 0 |
| 47 | 942 | 286 | 564 | perfect-fourth | 13952 | 2404 | 2.00 s | 364.1 ms | 23.8 ms | 0 |
| 48 | 1000 | 297 | 401 | minor-third | 11152 | 1926 | 1.51 s | 400.7 ms | 11.2 ms | 0 |
| 49 | 584 | 184 | 221 | augmented-fourth | 6446 | 1032 | 844.5 ms | 234.9 ms | 10.7 ms | 0 |
| 50 | 175 | 52 | 102 | minor-third | 2468 | 424 | 311.4 ms | 68.8 ms | 5.5 ms | 0 |
| 51 | 152 | 11 | 8 | golden | 693 | 131 | 135.1 ms | 66.1 ms | 7.0 ms | 0 |
| 52 | 1000 | 319 | 401 | perfect-fourth | 11055 | 1957 | 1.59 s | 413.7 ms | 13.2 ms | 0 |
| 53 | 811 | 222 | 40 | augmented-fourth | 3418 | 587 | 692.7 ms | 294.5 ms | 7.8 ms | 0 |
| 54 | 625 | 32 | 248 | minor-third | 5956 | 1075 | 1.20 s | 266.5 ms | 9.8 ms | 0 |
| 55 | 888 | 254 | 524 | perfect-fourth | 13134 | 2270 | 1.84 s | 342.9 ms | 16.7 ms | 0 |
| 56 | 1000 | 110 | 42 | perfect-fifth | 4271 | 773 | 874.9 ms | 429.9 ms | 8.7 ms | 0 |
| 57 | 973 | 55 | 553 | minor-third | 17015 | 2839 | 2.77 s | 447.7 ms | 19.0 ms | 0 |
| 58 | 628 | 61 | 236 | augmented-fourth | 6383 | 1059 | 1.32 s | 286.0 ms | 10.3 ms | 0 |
| 59 | 644 | 177 | 169 | golden | 4273 | 733 | 844.0 ms | 251.3 ms | 9.3 ms | 0 |
| 60 | 987 | 47 | 233 | golden | 8045 | 1355 | 1.57 s | 561.2 ms | 17.4 ms | 0 |
| 61 | 232 | 3 | 13 | perfect-fifth | 1077 | 197 | 236.8 ms | 107.8 ms | 9.2 ms | 0 |
| 62 | 449 | 136 | 189 | perfect-fifth | 5964 | 945 | 805.6 ms | 183.4 ms | 8.3 ms | 0 |
| 63 | 884 | 44 | 38 | augmented-fourth | 3986 | 719 | 905.3 ms | 379.3 ms | 9.0 ms | 0 |
| 64 | 1000 | 108 | 591 | perfect-fifth | 21665 | 3382 | 3.44 s | 503.5 ms | 19.9 ms | 0 |
| 65 | 201 | 5 | 61 | golden | 2195 | 348 | 393.9 ms | 96.7 ms | 11.0 ms | 0 |
| 66 | 827 | 0 | 213 | minor-third | 7028 | 1270 | 1.23 s | 392.2 ms | 11.4 ms | 0 |
| 67 | 257 | 0 | 145 | augmented-fourth | 4044 | 648 | 832.4 ms | 124.5 ms | 10.1 ms | 0 |
| 68 | 977 | 5 | 229 | major-third | 7844 | 1391 | 1.38 s | 479.5 ms | 10.5 ms | 0 |
| 69 | 698 | 76 | 171 | perfect-fifth | 7208 | 1164 | 1.03 s | 323.7 ms | 11.5 ms | 0 |
| 70 | 704 | 6 | 415 | golden | 11339 | 1817 | 2.89 s | 338.7 ms | 13.2 ms | 0 |
| 71 | 897 | 9 | 541 | minor-third | 14515 | 2496 | 2.88 s | 405.8 ms | 21.3 ms | 0 |
| 72 | 1000 | 0 | 405 | major-third | 12095 | 2083 | 2.29 s | 495.2 ms | 17.5 ms | 0 |
| 73 | 805 | 63 | 314 | augmented-fourth | 8751 | 1449 | 2.00 s | 392.0 ms | 14.0 ms | 0 |
| 74 | 917 | 260 | 46 | minor-third | 3808 | 654 | 664.0 ms | 316.9 ms | 8.3 ms | 0 |
| 75 | 668 | 200 | 154 | augmented-fourth | 4478 | 743 | 743.8 ms | 258.6 ms | 9.9 ms | 0 |
| 76 | 979 | 55 | 256 | minor-third | 7890 | 1409 | 1.38 s | 471.2 ms | 13.1 ms | 0 |
| 77 | 489 | 29 | 305 | augmented-fourth | 7089 | 1175 | 1.69 s | 209.9 ms | 12.9 ms | 0 |
| 78 | 223 | 10 | 60 | major-third | 1409 | 271 | 309.8 ms | 91.3 ms | 8.4 ms | 0 |
| 79 | 335 | 16 | 82 | golden | 2804 | 467 | 538.0 ms | 149.5 ms | 7.1 ms | 0 |
| 80 | 1000 | 286 | 251 | perfect-fourth | 7985 | 1413 | 1.17 s | 391.2 ms | 13.6 ms | 0 |
| 81 | 579 | 3 | 29 | minor-third | 2840 | 498 | 502.0 ms | 265.1 ms | 8.6 ms | 0 |
| 82 | 904 | 266 | 548 | perfect-fifth | 19609 | 3029 | 2.34 s | 432.8 ms | 12.3 ms | 0 |
| 83 | 936 | 0 | 551 | perfect-fifth | 19042 | 3038 | 3.87 s | 486.8 ms | 25.6 ms | 0 |
| 84 | 994 | 295 | 261 | augmented-fourth | 7619 | 1246 | 1.33 s | 410.0 ms | 13.7 ms | 0 |
| 85 | 211 | 0 | 147 | minor-third | 4346 | 724 | 679.7 ms | 95.7 ms | 19.0 ms | 0 |
| 86 | 8 | 0 | 2 | golden | 35 | 7 | 9.1 ms | 3.2 ms | 6.6 ms | 0 |
| 87 | 985 | 48 | 52 | major-third | 4394 | 787 | 797.7 ms | 457.4 ms | 11.2 ms | 0 |
| 88 | 1000 | 297 | 392 | perfect-fifth | 13796 | 2168 | 1.72 s | 426.5 ms | 8.8 ms | 0 |
| 89 | 786 | 69 | 199 | perfect-fourth | 6248 | 1129 | 1.30 s | 428.8 ms | 9.7 ms | 0 |
| 90 | 315 | 0 | 112 | perfect-fifth | 4463 | 720 | 727.5 ms | 163.4 ms | 13.6 ms | 0 |
| 91 | 946 | 7 | 243 | augmented-fourth | 8531 | 1410 | 1.87 s | 598.7 ms | 16.7 ms | 0 |
| 92 | 986 | 51 | 389 | perfect-fifth | 12856 | 2097 | 3.34 s | 583.6 ms | 17.3 ms | 0 |
| 93 | 304 | 2 | 79 | perfect-fourth | 2263 | 428 | 450.3 ms | 134.4 ms | 7.6 ms | 0 |
| 94 | 289 | 2 | 8 | minor-third | 1208 | 239 | 227.5 ms | 132.9 ms | 6.0 ms | 0 |
| 95 | 278 | 4 | 65 | minor-third | 2276 | 401 | 361.9 ms | 120.1 ms | 7.8 ms | 0 |
| 96 | 1000 | 101 | 282 | major-third | 7402 | 1353 | 1.47 s | 423.8 ms | 8.3 ms | 0 |
| 97 | 752 | 7 | 183 | augmented-fourth | 6346 | 1063 | 1.26 s | 350.1 ms | 12.6 ms | 0 |
| 98 | 20 | 1 | 2 | major-third | 77 | 13 | 15.9 ms | 5.8 ms | 4.9 ms | 0 |
| 99 | 96 | 25 | 43 | major-third | 1536 | 246 | 175.5 ms | 34.7 ms | 7.9 ms | 0 |
