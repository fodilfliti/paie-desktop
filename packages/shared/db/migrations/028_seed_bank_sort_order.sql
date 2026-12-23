-- 028_seed_bank_sort_order.sql — Seed default bank sort_order from Paie_old Paradox tb_banque.CD_BANQUE.
UPDATE ref_bank SET sort_order = 10 WHERE UPPER(code) = 'ORD'          AND sort_order = 0;
UPDATE ref_bank SET sort_order = 11 WHERE UPPER(code) = 'CCP'          AND sort_order = 0;
UPDATE ref_bank SET sort_order = 12 WHERE UPPER(code) = 'BNA'          AND sort_order = 0;
UPDATE ref_bank SET sort_order = 13 WHERE UPPER(code) = 'BEA'          AND sort_order = 0;
UPDATE ref_bank SET sort_order = 14 WHERE UPPER(code) = 'CPA'          AND sort_order = 0;
UPDATE ref_bank SET sort_order = 15 WHERE UPPER(code) = 'TRESOR'       AND sort_order = 0;
UPDATE ref_bank SET sort_order = 17 WHERE UPPER(code) = 'BADR'         AND sort_order = 0;
UPDATE ref_bank SET sort_order = 18 WHERE UPPER(code) = 'BDL'          AND sort_order = 0;
UPDATE ref_bank SET sort_order = 19 WHERE UPPER(code) = 'TRUST'        AND sort_order = 0;
UPDATE ref_bank SET sort_order = 20 WHERE UPPER(code) = 'CNEP'         AND sort_order = 0;
UPDATE ref_bank SET sort_order = 21 WHERE UPPER(code) IN ('SG', 'SGA') AND sort_order = 0;
UPDATE ref_bank SET sort_order = 22 WHERE UPPER(code) = 'AGB'          AND sort_order = 0;
