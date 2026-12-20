"""Summarize paired 3-second retention percentages by platform."""
import csv
import statistics
import sys
from collections import defaultdict

groups = defaultdict(list)
seen = set()
missing = 0
with open(sys.argv[1],encoding='utf-8-sig',newline='') as stream:
    for row in csv.DictReader(stream):
        platform = row['platform'].strip()
        key = platform,row['pair_id'].strip()
        if not all(key) or key in seen:
            raise ValueError(f'平台或编号为空，或样本重复 {key}')
        seen.add(key)
        pair = [row[k].strip() for k in ('before_3s_pct','after_3s_pct')]
        if '' in pair:
            missing += 1
            continue
        before,after = map(float,pair)
        if not (0 <= before <= 100 and 0 <= after <= 100):
            raise ValueError(f'留存率超出范围 {key}')
        groups[platform].append(after-before)
print(f'样本 {len(seen)}，缺少配对数据 {missing}')
for platform,values in groups.items():
    print(f'{platform} 有效 {len(values)}，提高 {sum(x>0 for x in values)}，变化中位数 {statistics.median(values):+.2f} 个百分点')
