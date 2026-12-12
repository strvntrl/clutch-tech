"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { roleLabel } from "@/lib/roles";
import monitor from "./MonitorHeader.module.css";
import styles from "./UserStatus.module.css";

export interface HeaderUser {
  fullName: string;
  role: string;
}

/** Status user yang sedang login + tombol logout (dipakai navbar PMC dan header monitor). */
export default function UserStatus({
  user,
  className = "",
}: {
  user: HeaderUser;
  className?: string;
}) {
  const router = useRouter();
  const [loggingOut, setLoggingOut] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  async function handleLogout() {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      setConfirmOpen(false);
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className={`${styles.group} ${className}`}>
      <div className={`${monitor.box} ${styles.userBox}`}>
        <span className={monitor.boxLabel}>{roleLabel(user.role)}</span>
        <span className={styles.userName} title={user.fullName}>
          {user.fullName}
        </span>
      </div>
      <button
        type="button"
        className={styles.logout}
        onClick={() => setConfirmOpen(true)}
        disabled={loggingOut}
      >
        {loggingOut ? "Keluar..." : "Logout"}
      </button>

      {confirmOpen && (
        <div className={styles.confirmOverlay} role="dialog" aria-modal="true" aria-label="Konfirmasi logout">
          <div className={styles.confirmBox}>
            <p className={styles.confirmTitle}>Konfirmasi Logout</p>
            <p className={styles.confirmText}>Apakah Anda yakin ingin keluar dari akun ini?</p>
            <div className={styles.confirmActions}>
              <button
                type="button"
                className={styles.confirmCancel}
                onClick={() => setConfirmOpen(false)}
                disabled={loggingOut}
              >
                Batal
              </button>
              <button
                type="button"
                className={styles.confirmOk}
                onClick={handleLogout}
                disabled={loggingOut}
              >
                {loggingOut ? "Keluar..." : "Ya, Logout"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
