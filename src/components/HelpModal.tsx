import React, { useState } from "react";
import { useI18n } from "../i18n/I18nProvider";

export type HelpTopic =
  | "load-backups"
  | "homeup-restore"
  | "nova-restore"
  | "play-icons"
  | "lawnchair-push";
export type ShellVariant = "powershell" | "bash";

const HOME_UP_GALAXY_STORE_URL =
  "https://galaxystore.samsung.com/detail/com.samsung.android.app.homestar";
const GOOD_LOCK_GALAXY_STORE_URL =
  "https://galaxystore.samsung.com/detail/com.samsung.android.goodlock";

/** Lawnchair 数据库在设备上的真实路径模板（包名为占位符）。 */
const LAWNCHAIR_DB_PATH = "/data/user/0/<package>/databases/launcher_<rows>_<cols>_<hotseat>.db";

interface NavigatorWithUAData extends Navigator {
  userAgentData?: {
    platform?: string;
  };
}

/**
 * Autodetect the user's host shell using modern User-Agent Client Hints
 * (`navigator.userAgentData.platform`), falling back to `navigator.platform` / `userAgent`.
 */
export function detectPreferredShell(nav?: NavigatorWithUAData): ShellVariant {
  const n =
    nav ?? (typeof navigator !== "undefined" ? (navigator as NavigatorWithUAData) : undefined);
  if (!n) return "bash";

  const clientHintPlatform = n.userAgentData?.platform?.trim() ?? "";
  if (clientHintPlatform) {
    return /^win/i.test(clientHintPlatform) ? "powershell" : "bash";
  }

  const legacyPlatform = `${n.platform ?? ""} ${n.userAgent ?? ""}`;
  return /\bwin(?:32|64|dows)/i.test(legacyPlatform) ? "powershell" : "bash";
}

export interface ExportCompletedInfo {
  target: "samsung" | "nova" | "lawnchair";
  filename: string;
  stamp?: string;
  savedDevPath?: string;
}

interface HelpModalProps {
  topic?: HelpTopic;
  exportInfo?: ExportCompletedInfo;
  onClose: () => void;
}

const ShellCommandSwitcher: React.FC<{
  commands: Record<ShellVariant, string>;
}> = ({ commands }) => {
  const { t } = useI18n();
  const [shell, setShell] = useState<ShellVariant>(() => detectPreferredShell());
  const [copied, setCopied] = useState(false);

  const activeCode = commands[shell];

  const handleCopy = (): void => {
    void navigator.clipboard?.writeText(activeCode).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="help-shell-switcher">
      <div className="help-shell-row">
        <label className="help-shell-select">
          <select
            className="form-select form-select-sm"
            value={shell}
            onChange={(e) => {
              setShell(e.target.value as ShellVariant);
              setCopied(false);
            }}
          >
            <option value="powershell">{t("help.shellPowerShell")}</option>
            <option value="bash">{t("help.shellBash")}</option>
          </select>
        </label>
        <button
          type="button"
          className="btn btn-sm btn-outline-info help-copy-btn"
          onClick={handleCopy}
        >
          <i className={`fas ${copied ? "fa-check" : "fa-copy"} me-1`} aria-hidden="true" />
          {copied ? t("help.copied") : t("help.copy")}
        </button>
      </div>
      <div className="help-path-box help-cmd-box">
        <pre className="mb-0">{activeCode}</pre>
      </div>
    </div>
  );
};

const HomeUpInstallNote: React.FC = () => {
  const { t } = useI18n();
  return (
    <p className="mb-2">
      <strong>{t("help.needHomeUpBefore")}</strong>{" "}
      <a
        href={HOME_UP_GALAXY_STORE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="help-ext-link"
      >
        Home Up
      </a>{" "}
      {t("help.needHomeUpMiddle")}{" "}
      <a
        href={GOOD_LOCK_GALAXY_STORE_URL}
        target="_blank"
        rel="noopener noreferrer"
        className="help-ext-link"
      >
        Good Lock
      </a>
      {t("help.needHomeUpAfter")}
    </p>
  );
};

const ADB_PULL_COMMANDS: Record<ShellVariant, string> = {
  powershell: `$latest = (adb shell "ls -1 /sdcard/Android/data/com.samsung.android.app.homestar/files/.AutoBackup/*.exml | sort | tail -n 1").Trim()
adb pull $latest .`,
  bash: `latest=$(adb shell 'ls -1 /sdcard/Android/data/com.samsung.android.app.homestar/files/.AutoBackup/*.exml | sort | tail -n 1' | tr -d '\\r')
adb pull "$latest" .`,
};

function buildSamsungPushCommands(filename: string, stamp?: string): Record<ShellVariant, string> {
  const resolvedStamp = stamp ?? filename.replace(/^homeup-backup-|\.zip$/g, "");
  return {
    powershell: `Expand-Archive -LiteralPath ".\\${filename}" -DestinationPath ".\\homeup-extracted" -Force
adb push ".\\homeup-extracted\\.AutoBackup\\${resolvedStamp}.exml" /sdcard/Android/data/com.samsung.android.app.homestar/files/.AutoBackup/${resolvedStamp}.exml
adb push ".\\homeup-extracted\\.AutoBackupPreview\\${resolvedStamp}.png" /sdcard/Android/data/com.samsung.android.app.homestar/files/.AutoBackupPreview/${resolvedStamp}.png`,
    bash: `unzip -o "${filename}" -d ./homeup-extracted
adb push "./homeup-extracted/.AutoBackup/${resolvedStamp}.exml" /sdcard/Android/data/com.samsung.android.app.homestar/files/.AutoBackup/${resolvedStamp}.exml
adb push "./homeup-extracted/.AutoBackupPreview/${resolvedStamp}.png" /sdcard/Android/data/com.samsung.android.app.homestar/files/.AutoBackupPreview/${resolvedStamp}.png`,
  };
}

function buildNovaPushCommands(filename: string): Record<ShellVariant, string> {
  return {
    powershell: `adb push ".\\${filename}" "/sdcard/Download/${filename}"`,
    bash: `adb push "./${filename}" "/sdcard/Download/${filename}"`,
  };
}

/** Lawnchair 数据库：拉取当前库、推送改好的库、重启启动器三段命令。 */
function buildLawnchairCommands(dbFilename: string): Record<ShellVariant, string> {
  return {
    powershell: `adb shell "su -c 'cp ${LAWNCHAIR_DB_PATH} /sdcard/CURRENT.db'"
adb pull /sdcard/CURRENT.db ".\\${dbFilename}"
adb push ".\\${dbFilename}" /sdcard/EDITED.db
adb shell "su -c 'cp /sdcard/EDITED.db ${LAWNCHAIR_DB_PATH}'"
adb shell "am force-stop <package>"
adb shell "am start -n <package>/<launcher-activity>"`,
    bash: `adb shell "su -c 'cp ${LAWNCHAIR_DB_PATH} /sdcard/CURRENT.db'"
adb pull /sdcard/CURRENT.db "./${dbFilename}"
adb push "./${dbFilename}" /sdcard/EDITED.db
adb shell "su -c 'cp /sdcard/EDITED.db ${LAWNCHAIR_DB_PATH}'"
adb shell "am force-stop <package>"
adb shell "am start -n <package>/<launcher-activity>"`,
  };
}

const HelpBody: React.FC<{ topic: HelpTopic }> = ({ topic }) => {
  const { t } = useI18n();

  if (topic === "load-backups") {
    return (
      <>
        <h6 className="fw-bold text-info">{t("help.loadBackups.novaHeading")}</h6>
        <ol className="ps-3 mb-3">
          <li>
            {t("help.loadBackups.novaStep1Before")}{" "}
            <strong>{t("help.loadBackups.novaSettingsPath")}</strong>
            {t("help.loadBackups.novaStep1After")}
          </li>
          <li>{t("help.loadBackups.novaStep2")}</li>
        </ol>

        <h6 className="fw-bold text-info">{t("help.loadBackups.samsungHeading")}</h6>
        <HomeUpInstallNote />
        <p className="mb-2">{t("help.loadBackups.samsungIntroBefore")}</p>

        <div className="mb-2">
          <strong>{t("help.loadBackups.usbOption")}</strong>
          <ol className="ps-3 mt-1 mb-2">
            <li>
              {t("help.loadBackups.usbStep1Before")}{" "}
              <strong>{t("help.loadBackups.usbFileMode")}</strong>
              {t("help.loadBackups.usbStep1After")}
            </li>
            <li>
              {t("help.loadBackups.usbStep2Before")} <code>.</code>
              {t("help.loadBackups.usbStep2After")}
              <div className="help-path-box mt-1 mb-1">
                Internal storage/Android/data/com.samsung.android.app.homestar/files/.AutoBackup/
              </div>
            </li>
            <li>
              {t("help.loadBackups.usbStep3Before")} <code>&lt;timestamp&gt;.exml</code>{" "}
              {t("help.loadBackups.usbStep3Middle")}
            </li>
          </ol>
        </div>

        <div>
          <strong>{t("help.loadBackups.adbOption")}</strong>
          <p className="mb-2 text-muted small">{t("help.loadBackups.adbNote")}</p>
          <ShellCommandSwitcher commands={ADB_PULL_COMMANDS} />
        </div>
      </>
    );
  }

  if (topic === "homeup-restore") {
    return (
      <>
        <HomeUpInstallNote />
        <p className="mb-2">
          {t("help.homeupRestore.introBefore")} <strong>Home Up Bundle (.zip)</strong>{" "}
          {t("help.homeupRestore.introMiddle")} <code>.png</code>{" "}
          {t("help.homeupRestore.introAfter")}
        </p>

        <div className="help-path-box mb-3">
          Android/data/com.samsung.android.app.homestar/files/
          <br />
          ├── .AutoBackup/&lt;timestamp&gt;.exml &nbsp;&nbsp;&nbsp;&nbsp;
          {t("help.homeupRestore.layoutFileNote")}
          <br />
          └── .AutoBackupPreview/&lt;timestamp&gt;.png &nbsp;
          {t("help.homeupRestore.previewFileNote")}
        </div>

        <h6 className="fw-bold text-info">{t("help.homeupRestore.usbHeading")}</h6>
        <ol className="ps-3 mb-3">
          <li>{t("help.homeupRestore.usbStep1")}</li>
          <li>
            {t("help.homeupRestore.usbStep2Before")}{" "}
            <strong>{t("help.homeupRestore.usbTransferMode")}</strong>{" "}
            {t("help.homeupRestore.usbStep2Middle")} <code>.exml</code>{" "}
            {t("help.homeupRestore.usbStep2And")} <code>.png</code>{" "}
            {t("help.homeupRestore.usbStep2After")}{" "}
            <code>Internal storage/Android/data/com.samsung.android.app.homestar/files/</code>.
          </li>
          <li>
            {t("help.homeupRestore.usbStep3Before")}{" "}
            <strong>{t("help.homeupRestore.homeUpPath")}</strong>{" "}
            {t("help.homeupRestore.usbStep3After")}
          </li>
        </ol>

        <h6 className="fw-bold text-info">{t("help.homeupRestore.adbHeading")}</h6>
        <p className="mb-0">
          {t("help.homeupRestore.adbNoteBefore")} <strong>Export Home Up Bundle (.zip)</strong>
          {t("help.homeupRestore.adbNoteAfter")}
        </p>
      </>
    );
  }

  if (topic === "nova-restore") {
    return (
      <ol className="ps-3 mb-0">
        <li>
          {t("help.novaRestore.step1Before")} <code>.novabackup</code>{" "}
          {t("help.novaRestore.step1After")} <code>adb push</code>).
        </li>
        <li>
          {t("help.novaRestore.step2Before")}{" "}
          <strong>{t("help.novaRestore.novaRestorePath")}</strong>{" "}
          {t("help.novaRestore.step2After")} <code>.novabackup</code>{" "}
          {t("help.novaRestore.step2Tail")}
        </li>
        <li>{t("help.novaRestore.step3")}</li>
      </ol>
    );
  }

  if (topic === "play-icons") {
    return (
      <>
        <p className="mb-3">
          {t("help.playIcons.introBefore")} <code>com.spotify.music</code>{" "}
          {t("help.playIcons.introAfter")}
        </p>

        <h6 className="fw-bold text-info">{t("help.playIcons.sharedHeading")}</h6>
        <p className="mb-0">
          {t("help.playIcons.sharedBodyBefore")}{" "}
          <strong>{t("help.playIcons.offByDefault")}</strong>
          {t("help.playIcons.sharedBodyMiddle")}{" "}
          <strong>{t("help.playIcons.playStore")}</strong>,{" "}
          <strong>{t("help.playIcons.galaxyStore")}</strong>{" "}
          {t("help.playIcons.sharedBodyAfter")}
        </p>
      </>
    );
  }

  return (
    <>
      <p className="mb-2">{t("help.lawnchairPush.intro")}</p>
      <p className="mb-3">
        {t("help.lawnchairPush.pathNoteBefore")} <code>/data/user/0/</code>{" "}
        {t("help.lawnchairPush.pathNoteMiddle")} <code>/data/data/</code>
        {t("help.lawnchairPush.pathNoteAfter")}
      </p>
      <ShellCommandSwitcher commands={buildLawnchairCommands("launcher.db")} />
      <p className="mt-2 mb-0 text-info">{t("help.lawnchairPush.restartNote")}</p>
    </>
  );
};

/**
 * HelpTopic → 标题字典键的显式映射。
 * 用字面量联合表而不是模板字符串，才能让 `t()` 在编译期校验键名。
 */
const TOPIC_TITLE_KEYS = {
  "load-backups": "help.loadBackups.title",
  "homeup-restore": "help.homeupRestore.title",
  "nova-restore": "help.novaRestore.title",
  "play-icons": "help.playIcons.title",
  "lawnchair-push": "help.lawnchairPush.title",
} as const;

const HelpModal: React.FC<HelpModalProps> = ({ topic, exportInfo, onClose }) => {
  const { t } = useI18n();
  let title = "";
  let body: React.ReactNode = null;

  if (exportInfo) {
    title = t("help.exportedTitle", { filename: exportInfo.filename });
    if (exportInfo.target === "samsung") {
      const cmds = buildSamsungPushCommands(exportInfo.filename, exportInfo.stamp);
      body = (
        <>
          {exportInfo.savedDevPath && (
            <div className="alert alert-success py-2 mb-3">
              {t("help.savedDirectly")} <code>{exportInfo.savedDevPath}</code>
            </div>
          )}
          <p className="mb-2">
            Run this from the folder where <code>{exportInfo.filename}</code> was saved to extract
            and push both the layout and its preview card onto your phone:
          </p>
          <ShellCommandSwitcher commands={cmds} />
          <div className="mt-3 mb-2">
            <strong>Or via USB File Transfer:</strong> Extract <code>{exportInfo.filename}</code>{" "}
            (with hidden files visible) and copy <code>.AutoBackup</code> and{" "}
            <code>.AutoBackupPreview</code> into{" "}
            <code>Internal storage/Android/data/com.samsung.android.app.homestar/files/</code>.
          </div>
          <p className="mb-0 text-info">
            Then open <strong>Home Up → Home screen → Backup and Restore</strong> on your phone and
            tap the newest backup entry to apply!
          </p>
        </>
      );
    } else if (exportInfo.target === "lawnchair") {
      body = (
        <>
          {exportInfo.savedDevPath && (
            <div className="alert alert-success py-2 mb-3">
              {t("help.savedDirectly")} <code>{exportInfo.savedDevPath}</code>
            </div>
          )}
          <p className="mb-2">{t("help.lawnchairPush.intro")}</p>
          <ShellCommandSwitcher commands={buildLawnchairCommands(exportInfo.filename)} />
          <p className="mt-2 mb-0 text-info">{t("help.lawnchairPush.restartNote")}</p>
        </>
      );
    } else {
      const cmds = buildNovaPushCommands(exportInfo.filename);
      body = (
        <>
          {exportInfo.savedDevPath && (
            <div className="alert alert-success py-2 mb-3">
              {t("help.savedDirectly")} <code>{exportInfo.savedDevPath}</code>
            </div>
          )}
          <p className="mb-2">
            Push <code>{exportInfo.filename}</code> to your phone&rsquo;s Downloads folder via ADB
            (or copy via USB / Google Drive):
          </p>
          <ShellCommandSwitcher commands={cmds} />
          <p className="mt-2 mb-0">
            Then open{" "}
            <strong>Nova Settings → Backup &amp; restore → Restore or manage backups</strong> and
            select <code>{exportInfo.filename}</code>.
          </p>
        </>
      );
    }
  } else if (topic) {
    title = t(TOPIC_TITLE_KEYS[topic]);
    body = <HelpBody topic={topic} />;
  }

  return (
    <div className="folder-modal-backdrop" onClick={onClose}>
      <div
        className="help-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="folder-modal-header mb-2">
          <h5 className="mb-0">{title}</h5>
          <button
            type="button"
            className="btn btn-sm btn-outline-light ms-2"
            onClick={onClose}
            aria-label={t("help.close")}
          >
            <i className="fas fa-times" aria-hidden="true" />
          </button>
        </div>
        <div className="help-modal-body">{body}</div>
      </div>
    </div>
  );
};

export default HelpModal;
