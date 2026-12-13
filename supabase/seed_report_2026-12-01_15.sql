-- ============================================================
-- SEED DEMO DATA LAPORAN PRODUKSI (PMC)
-- Periode : 2026-12-01 s/d 2026-12-15 (15 hari)
-- Seksi   : DRILLING (semua mesin + BOR ULANG) dan HOTPRESS
-- Tujuan  : memastikan laporan menampilkan data PMC sampai 15 Des 2026
--           untuk semua area/seksi, dengan variasi naik-turun (tidak datar).
--
-- AMAN:
-- - Tidak menimpa/overwrite data detail yang sudah ada.
-- - Hanya mengisi slot (entry/machine/row) yang BELUM punya data.
-- Jalankan di Supabase -> SQL Editor.
-- ============================================================

BEGIN;

DO $$
DECLARE
  v_drilling_stage_id  bigint;
  v_hotpress_stage_id  bigint;
  v_shift_id           bigint;
  v_shift_code         text;
  v_machine_id         bigint;
  v_machine_code       text;
  v_entry_id           bigint;
  v_day                date;
  v_i                  int;  -- indeks hari 1..15
  v_s                  int;  -- indeks shift 1..3
  v_m                  int;  -- indeks mesin (0-based)
  v_target             int;
  v_actual             int;
  v_ng                 int;
  v_baik               int;
  v_rusak              int;
  v_has_detail         boolean;
  v_row_no             int;
BEGIN
  SELECT stage_id INTO v_drilling_stage_id FROM process_stage WHERE stage_code = 'DRILLING' LIMIT 1;
  SELECT stage_id INTO v_hotpress_stage_id FROM process_stage WHERE stage_code = 'HOTPRESS' LIMIT 1;

  IF v_drilling_stage_id IS NULL AND v_hotpress_stage_id IS NULL THEN
    RAISE EXCEPTION 'process_stage DRILLING/HOTPRESS tidak ditemukan. Pastikan master process_stage sudah terisi.';
  END IF;

  FOR v_i IN 1..15 LOOP
    v_day := date '2026-12-01' + (v_i - 1);

    FOR v_s IN 1..3 LOOP
      v_shift_code := 'SHIFT-' || v_s;
      SELECT shift_id INTO v_shift_id FROM shift WHERE shift_code = v_shift_code LIMIT 1;
      IF v_shift_id IS NULL THEN
        CONTINUE;
      END IF;

      -- =========================
      -- DRILLING (semua mesin + BOR ULANG)
      -- =========================
      IF v_drilling_stage_id IS NOT NULL THEN
        INSERT INTO pmc_entry (entry_date, shift_id, stage_id)
        VALUES (v_day, v_shift_id, v_drilling_stage_id)
        ON CONFLICT (entry_date, shift_id, stage_id) DO NOTHING;

        SELECT entry_id INTO v_entry_id
        FROM pmc_entry
        WHERE entry_date = v_day AND shift_id = v_shift_id AND stage_id = v_drilling_stage_id;

        -- Isi per mesin drilling agar semua area tidak kosong
        FOR v_machine_id, v_machine_code, v_m IN
          SELECT m.machine_id, m.machine_code,
                 (ROW_NUMBER() OVER (ORDER BY m.machine_code) - 1)::int
          FROM machine m
          JOIN process_stage ps ON ps.stage_id = m.stage_id
          WHERE ps.stage_code = 'DRILLING'
          ORDER BY m.machine_code
        LOOP
          v_row_no := v_m * 4; -- slot pertama tiap mesin (sesuai konvensi form)
          v_target := 180 + ((v_s - 1) * 20) + (v_m * 5);
          -- variasi naik-turun per hari/shift/mesin
          v_actual := GREATEST(0, v_target - 30 + ((v_i * 9 + v_s * 13 + v_m * 7) % 65) - 20);
          v_ng     := (v_i * 2 + v_s * 3 + v_m) % 9;

          SELECT EXISTS(
            SELECT 1 FROM pmc_entry_detail d
            WHERE d.entry_id = v_entry_id AND d.machine_id = v_machine_id
          ) INTO v_has_detail;

          IF NOT v_has_detail THEN
            INSERT INTO pmc_entry_detail (
              entry_id, row_no, machine_id, part_id, operator_id,
              target_qty, actual_qty, reject_qty,
              jumlah_mata_bor, ukuran_bor, keterangan, jam_operasional,
              is_checked, checked_by, checked_at, updated_at
            ) VALUES (
              v_entry_id, v_row_no, v_machine_id, NULL, NULL,
              v_target, v_actual, v_ng,
              NULL, NULL, NULL, NULL,
              false, NULL, NULL, NOW()
            )
            ON CONFLICT (entry_id, row_no) DO NOTHING;
          END IF;
        END LOOP;

        -- BOR ULANG (area tambahan, tanpa machine_id) — tetap diisi agar tidak kosong
        v_row_no := 20;
        SELECT EXISTS(
          SELECT 1 FROM pmc_entry_detail d
          WHERE d.entry_id = v_entry_id AND d.machine_id IS NULL AND d.row_no BETWEEN 20 AND 23
        ) INTO v_has_detail;

        IF NOT v_has_detail THEN
          v_target := 100 + ((v_s - 1) * 10);
          v_actual := GREATEST(0, v_target - 15 + ((v_i * 7 + v_s * 11) % 35) - 10);
          v_ng := (v_i + v_s * 2) % 5;
          INSERT INTO pmc_entry_detail (
            entry_id, row_no, machine_id, part_id, operator_id,
            target_qty, actual_qty, reject_qty,
            jumlah_mata_bor, ukuran_bor, keterangan, jam_operasional,
            is_checked, checked_by, checked_at, updated_at
          ) VALUES (
            v_entry_id, v_row_no, NULL, NULL, NULL,
            v_target, v_actual, v_ng,
            NULL, NULL, NULL, NULL,
            false, NULL, NULL, NOW()
          )
          ON CONFLICT (entry_id, row_no) DO NOTHING;
        END IF;
      END IF;

      -- =========================
      -- HOTPRESS
      -- =========================
      IF v_hotpress_stage_id IS NOT NULL THEN
        v_target := 420 + ((v_s - 1) * 30);                           -- 420/450/480
        v_baik   := GREATEST(0, v_target - 40 + ((v_i * 11 + v_s * 7) % 90) - 30);
        v_rusak  := (v_i * 3 + v_s * 5) % 18;                         -- 0..17

        INSERT INTO pmc_entry (entry_date, shift_id, stage_id, target_qty)
        VALUES (v_day, v_shift_id, v_hotpress_stage_id, v_target)
        ON CONFLICT (entry_date, shift_id, stage_id) DO NOTHING;

        -- Pastikan target terisi kalau entry sudah ada tapi target masih kosong/0
        UPDATE pmc_entry
        SET target_qty = v_target, updated_at = NOW()
        WHERE entry_date = v_day AND shift_id = v_shift_id AND stage_id = v_hotpress_stage_id
          AND COALESCE(target_qty, 0) = 0;

        SELECT entry_id INTO v_entry_id
        FROM pmc_entry
        WHERE entry_date = v_day AND shift_id = v_shift_id AND stage_id = v_hotpress_stage_id;

        SELECT EXISTS(SELECT 1 FROM pmc_hotpress_detail d WHERE d.entry_id = v_entry_id) INTO v_has_detail;
        IF NOT v_has_detail THEN
          INSERT INTO pmc_hotpress_detail (
            entry_id, row_no, no_wos, mc_no, part_id,
            berat_pcs, hasil_kg, baik, rusak, total_hasil,
            reff_no, start_proses, finish_proses, operator_id, keterangan,
            is_checked, checked_by, checked_at, updated_at
          ) VALUES (
            v_entry_id, 0, NULL, NULL, NULL,
            NULL, NULL, v_baik, v_rusak, (v_baik + v_rusak),
            NULL, NULL, NULL, NULL, NULL,
            false, NULL, NULL, NOW()
          )
          ON CONFLICT (entry_id, row_no) DO NOTHING;
        END IF;
      END IF;

    END LOOP;
  END LOOP;
END $$;

COMMIT;

-- Cek hasil ringkas (harus ada data sampai 2026-12-15 untuk semua area)
SELECT ps.stage_code,
       MIN(pe.entry_date) AS dari,
       MAX(pe.entry_date) AS sampai,
       COUNT(DISTINCT pe.entry_date) AS jumlah_hari,
       COUNT(*) AS jumlah_entry
FROM pmc_entry pe
JOIN process_stage ps ON ps.stage_id = pe.stage_id
WHERE pe.entry_date BETWEEN '2026-12-01' AND '2026-12-15'
  AND ps.stage_code IN ('DRILLING', 'HOTPRESS')
GROUP BY ps.stage_code
ORDER BY ps.stage_code;
