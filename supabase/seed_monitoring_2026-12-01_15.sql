-- ============================================================
-- SEED DEMO DATA MONITORING DASHBOARD (machine_process_log)
-- Periode : 2026-12-01 s/d 2026-12-15 (15 hari)
-- Area    : PREFORMING, DRILLING, HOTPRESS (semua mesin)
-- Tujuan  : dashboard monitoring menampilkan data sampai 15 Des 2026
--           (FULL 1 shift, tidak kosong), dengan variasi naik-turun.
--
-- CATATAN:
-- - Data log yang sudah "full" (ada event sampai 3/4 akhir shift) tidak diubah.
-- - Data seed lama yang SPARSE (hanya awal shift) akan diganti agar full 1 shift.
-- - press_station_cycle periode demo (1-15 Des 2026) di-reset agar hotpress re-sync dari log yang benar.
-- - Jalankan di Supabase -> SQL Editor.
-- ============================================================

BEGIN;

DO $$
DECLARE
  v_day          date;
  v_i            int;  -- hari 1..15
  v_s            int;  -- shift 1..3
  v_b            int;  -- blok (untuk drilling burst)
  v_block_count  int;
  v_shift_id     bigint;
  v_shift_code   text;
  v_start_time   time;
  v_end_time     time;
  v_is_overnight boolean;
  v_start_ts     timestamp;
  v_end_ts       timestamp;
  v_duration_sec int;
  v_machine_id   bigint;
  v_machine_code text;
  v_m            int;  -- index mesin
  v_count        int;
  v_step_sec     int;
  v_offset_sec   int;
  v_exists       boolean;
  v_has_late     boolean;
  v_part_id      bigint;
  v_operator_id  bigint;
BEGIN
  -- Ambil 1 part & 1 operator aktif (untuk partno/operator di dashboard)
  SELECT part_id INTO v_part_id FROM part WHERE is_active ORDER BY part_id LIMIT 1;
  SELECT operator_id INTO v_operator_id FROM operator WHERE is_active ORDER BY operator_id LIMIT 1;

  FOR v_i IN 1..15 LOOP
    v_day := date '2026-12-01' + (v_i - 1);

    FOR v_s IN 1..3 LOOP
      v_shift_code := 'SHIFT-' || v_s;
      SELECT shift_id, start_time, end_time, is_overnight
      INTO v_shift_id, v_start_time, v_end_time, v_is_overnight
      FROM shift WHERE shift_code = v_shift_code LIMIT 1;

      IF v_shift_id IS NULL THEN
        CONTINUE;
      END IF;

      v_start_ts := (v_day + v_start_time);
      v_end_ts := (v_day + v_end_time) + CASE WHEN v_is_overnight THEN interval '1 day' ELSE interval '0' END;
      v_duration_sec := GREATEST(3600, EXTRACT(EPOCH FROM (v_end_ts - v_start_ts))::int);

      -- =========================
      -- PREFORMING (2 sisi: station_no 1=A, 2=B) — kontinu sepanjang shift
      -- =========================
      FOR v_machine_id, v_machine_code, v_m IN
        SELECT m.machine_id, m.machine_code, (ROW_NUMBER() OVER (ORDER BY m.machine_code) - 1)::int
        FROM machine m
        JOIN process_stage ps ON ps.stage_id = m.stage_id
        WHERE ps.stage_code = 'PREFORMING'
        ORDER BY m.machine_code
      LOOP
        -- Sisi A (station_no = 1)
        SELECT EXISTS(
          SELECT 1 FROM machine_process_log l
          WHERE l.machine_id = v_machine_id
            AND l.event_time >= v_start_ts AND l.event_time < v_end_ts
            AND COALESCE(l.station_no, 1) = 1
        ) INTO v_exists;
        IF v_exists THEN
          -- Jika data ada tapi sparse (tidak sampai 3/4 shift), bersihkan & isi ulang
          SELECT EXISTS(
            SELECT 1 FROM machine_process_log l
            WHERE l.machine_id = v_machine_id
              AND l.event_time >= v_start_ts + ((v_duration_sec * 3 / 4) || ' seconds')::interval
              AND l.event_time < v_end_ts
              AND COALESCE(l.station_no, 1) = 1
          ) INTO v_has_late;
          IF NOT v_has_late THEN
            DELETE FROM machine_process_log
            WHERE machine_id = v_machine_id
              AND event_time >= v_start_ts AND event_time < v_end_ts
              AND COALESCE(station_no, 1) = 1;
            v_exists := false;
          END IF;
        END IF;

        IF NOT v_exists THEN
          v_step_sec := 110 + ((v_i + v_s + v_m) % 35);           -- 110..144 detik (full shift)
          v_offset_sec := 180 + ((v_m * 60 + v_s * 30) % 300);
          v_count := GREATEST(10, (v_duration_sec - v_offset_sec - 300) / v_step_sec);
          v_count := GREATEST(10, v_count - ((v_i * 3 + v_s * 5 + v_m * 2) % 40));
          INSERT INTO machine_process_log (machine_id, station_no, event_time, shift_id, part_id, operator_id)
          SELECT v_machine_id, 1,
                 v_start_ts + ((v_offset_sec + g.n * v_step_sec) || ' seconds')::interval,
                 v_shift_id, v_part_id, v_operator_id
          FROM generate_series(0, v_count - 1) AS g(n);
        END IF;

        -- Sisi B (station_no = 2)
        SELECT EXISTS(
          SELECT 1 FROM machine_process_log l
          WHERE l.machine_id = v_machine_id
            AND l.event_time >= v_start_ts AND l.event_time < v_end_ts
            AND l.station_no = 2
        ) INTO v_exists;
        IF v_exists THEN
          SELECT EXISTS(
            SELECT 1 FROM machine_process_log l
            WHERE l.machine_id = v_machine_id
              AND l.event_time >= v_start_ts + ((v_duration_sec * 3 / 4) || ' seconds')::interval
              AND l.event_time < v_end_ts
              AND l.station_no = 2
          ) INTO v_has_late;
          IF NOT v_has_late THEN
            DELETE FROM machine_process_log
            WHERE machine_id = v_machine_id
              AND event_time >= v_start_ts AND event_time < v_end_ts
              AND station_no = 2;
            v_exists := false;
          END IF;
        END IF;

        IF NOT v_exists THEN
          v_step_sec := 115 + ((v_i + v_s + v_m + 2) % 35);       -- 115..149 detik
          v_offset_sec := 240 + ((v_m * 45 + v_s * 40) % 300);
          v_count := GREATEST(10, (v_duration_sec - v_offset_sec - 300) / v_step_sec);
          v_count := GREATEST(10, v_count - ((v_i * 5 + v_s * 3 + v_m * 4) % 45));
          INSERT INTO machine_process_log (machine_id, station_no, event_time, shift_id, part_id, operator_id)
          SELECT v_machine_id, 2,
                 v_start_ts + ((v_offset_sec + g.n * v_step_sec) || ' seconds')::interval,
                 v_shift_id, v_part_id, v_operator_id
          FROM generate_series(0, v_count - 1) AS g(n);
        END IF;
      END LOOP;

      -- =========================
      -- DRILLING — 8 blok per shift agar chart NAIK-TURUN & FULL 1 SHIFT
      -- =========================
      FOR v_machine_id, v_machine_code, v_m IN
        SELECT m.machine_id, m.machine_code, (ROW_NUMBER() OVER (ORDER BY m.machine_code) - 1)::int
        FROM machine m
        JOIN process_stage ps ON ps.stage_id = m.stage_id
        WHERE ps.stage_code = 'DRILLING'
        ORDER BY m.machine_code
      LOOP
        -- Jika data lama sparse (tidak ada data di 3/4 akhir shift), hapus & isi ulang penuh
        SELECT EXISTS(
          SELECT 1 FROM machine_process_log l
          WHERE l.machine_id = v_machine_id
            AND l.event_time >= v_start_ts AND l.event_time < v_end_ts
        ) INTO v_exists;
        IF v_exists THEN
          SELECT EXISTS(
            SELECT 1 FROM machine_process_log l
            WHERE l.machine_id = v_machine_id
              AND l.event_time >= v_start_ts + ((v_duration_sec * 3 / 4) || ' seconds')::interval
              AND l.event_time < v_end_ts
          ) INTO v_has_late;
          IF NOT v_has_late THEN
            DELETE FROM machine_process_log
            WHERE machine_id = v_machine_id
              AND event_time >= v_start_ts AND event_time < v_end_ts;
            v_exists := false;
          END IF;
        END IF;

        IF NOT v_exists THEN
          -- 8 blok tersebar sepanjang shift = full 1 shift, tiap jam ada data
          v_block_count := 8;
          FOR v_b IN 0..(v_block_count - 1) LOOP
            v_offset_sec := (v_duration_sec * v_b / v_block_count)
                            + 120
                            + ((v_m * 29 + v_s * 43 + v_b * 17) % 300);
            -- variasi besar antar blok (naik-turun)
            v_count := 25 + ((v_i * 13 + v_s * 9 + v_m * 7 + v_b * 19) % 70); -- 25..94
            -- jarak event rapat (<60 detik) supaya terbaca UPTIME
            v_step_sec := 26 + ((v_i + v_s + v_m + v_b) % 9);                 -- 26..34
            -- batasi agar tidak lewat akhir shift
            v_count := LEAST(v_count, GREATEST(0, (v_duration_sec - v_offset_sec - 180) / v_step_sec));

            IF v_count > 0 THEN
              INSERT INTO machine_process_log (machine_id, event_time, shift_id, part_id, operator_id)
              SELECT v_machine_id,
                     v_start_ts + ((v_offset_sec + g.n * v_step_sec) || ' seconds')::interval,
                     v_shift_id, v_part_id, v_operator_id
              FROM generate_series(0, v_count - 1) AS g(n);
            END IF;
          END LOOP;
        END IF;
      END LOOP;

      -- =========================
      -- HOTPRESS — kontinu sepanjang shift (gap < 600 detik, tidak BREAKDOWN)
      -- =========================
      FOR v_machine_id, v_machine_code, v_m IN
        SELECT m.machine_id, m.machine_code, (ROW_NUMBER() OVER (ORDER BY m.machine_code) - 1)::int
        FROM machine m
        JOIN process_stage ps ON ps.stage_id = m.stage_id
        WHERE ps.stage_code = 'HOTPRESS'
        ORDER BY m.machine_code
      LOOP
        SELECT EXISTS(
          SELECT 1 FROM machine_process_log l
          WHERE l.machine_id = v_machine_id
            AND l.event_time >= v_start_ts AND l.event_time < v_end_ts
        ) INTO v_exists;
        IF v_exists THEN
          SELECT EXISTS(
            SELECT 1 FROM machine_process_log l
            WHERE l.machine_id = v_machine_id
              AND l.event_time >= v_start_ts + ((v_duration_sec * 3 / 4) || ' seconds')::interval
              AND l.event_time < v_end_ts
          ) INTO v_has_late;
          IF NOT v_has_late THEN
            DELETE FROM machine_process_log
            WHERE machine_id = v_machine_id
              AND event_time >= v_start_ts AND event_time < v_end_ts;
            v_exists := false;
          END IF;
        END IF;

        IF NOT v_exists THEN
          -- step 140..199 detik (< 600 detik) => tidak ada breakdown, full shift
          v_step_sec := 140 + ((v_i + v_s + v_m) % 60);
          v_offset_sec := 180 + ((v_m * 40 + v_s * 30) % 240);
          v_count := GREATEST(10, (v_duration_sec - v_offset_sec - 240) / v_step_sec);
          -- variasi jumlah (naik-turun antar hari/mesin/shift)
          v_count := GREATEST(10, v_count - ((v_i * 4 + v_s * 6 + v_m * 3) % 35));

          INSERT INTO machine_process_log (machine_id, event_time, shift_id, part_id, operator_id)
          SELECT v_machine_id,
                 v_start_ts + ((v_offset_sec + g.n * v_step_sec) || ' seconds')::interval,
                 v_shift_id, v_part_id, v_operator_id
          FROM generate_series(0, v_count - 1) AS g(n);
        END IF;
      END LOOP;

    END LOOP;
  END LOOP;
END $$;

-- Isi part_id/operator_id yang masih kosong pada data demo (agar partno/operator tampil)
UPDATE machine_process_log
SET part_id = (SELECT part_id FROM part WHERE is_active ORDER BY part_id LIMIT 1)
WHERE part_id IS NULL
  AND event_time >= '2026-12-01 00:00:00' AND event_time < '2026-12-16 23:59:59'
  AND EXISTS (SELECT 1 FROM part WHERE is_active);

UPDATE machine_process_log
SET operator_id = (SELECT operator_id FROM operator WHERE is_active ORDER BY operator_id LIMIT 1)
WHERE operator_id IS NULL
  AND event_time >= '2026-12-01 00:00:00' AND event_time < '2026-12-16 23:59:59'
  AND EXISTS (SELECT 1 FROM operator WHERE is_active);

-- Bersihkan press_station_cycle periode demo agar re-sync hotpress pakai log yang sudah benar
DELETE FROM press_station_cycle
WHERE start_time >= '2026-12-01 00:00:00'
  AND start_time <  '2026-12-16 23:59:59';

COMMIT;

-- Cek hasil ringkas monitoring per area (sampai 15 Des 2026)
SELECT ps.stage_code,
       MIN(DATE(l.event_time - INTERVAL '7 hours')) AS dari,
       MAX(DATE(l.event_time - INTERVAL '7 hours')) AS sampai,
       COUNT(DISTINCT DATE(l.event_time - INTERVAL '7 hours')) AS jumlah_hari,
       COUNT(*) AS jumlah_event
FROM machine_process_log l
JOIN machine m ON m.machine_id = l.machine_id
JOIN process_stage ps ON ps.stage_id = m.stage_id
WHERE l.event_time >= '2026-12-01 00:00:00'
  AND l.event_time <  '2026-12-16 23:59:59'
  AND ps.stage_code IN ('PREFORMING', 'DRILLING', 'HOTPRESS')
GROUP BY ps.stage_code
ORDER BY ps.stage_code;
