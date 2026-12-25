# Every size, both courses, three seeds each, reduced motion, the solo game. One browser at a time. Run from the repository root.
for run in "390 course=desert" "844 course=desert" "1280 course=desert" "390 course=mountain" "844 course=mountain" "1280 course=mountain" \
  "390 course=desert&seed=3" "844 course=desert&seed=11" "1280 course=desert&seed=42" "390 course=mountain&seed=7" "844 course=mountain&seed=19" "1280 course=mountain&seed=2025" \
  "390 course=mountain&racers=1" "390r course=desert&seed=8" "390 solo" "844 solo&course=mountain" "1280 solo&course=desert"; do
  timeout 200 node tests/drive.mjs ${run% *} "${run#* }" shots/final 10 2>&1 | grep -v "Player body"
done
