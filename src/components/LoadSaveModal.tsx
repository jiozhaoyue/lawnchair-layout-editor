import React, { useEffect, useMemo, useState } from "react";
import {
  formatBackupDate,
  formatRelativeTimeAgo,
  type SavedWorkspaceRecord,
} from "../core/persistence";
import { useI18n } from "../i18n/I18nProvider";

interface LoadSaveModalProps {
  saves: SavedWorkspaceRecord[];
  onLoadSave: (record: SavedWorkspaceRecord) => void;
  onDeleteSave: (id: string) => void;
  onClose: () => void;
}

const SavePreviewThumb: React.FC<{ bytes?: Uint8Array }> = ({ bytes }) => {
  const url = useMemo(() => {
    if (!bytes || bytes.byteLength === 0) return undefined;
    return URL.createObjectURL(new Blob([bytes as unknown as BlobPart], { type: "image/png" }));
  }, [bytes]);

  useEffect(() => {
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [url]);

  if (!url) {
    return (
      <div className="save-card-thumb save-card-thumb-placeholder">
        <i className="fas fa-mobile-alt" />
      </div>
    );
  }

  return <img src={url} alt="" className="save-card-thumb" />;
};

const LoadSaveModal: React.FC<LoadSaveModalProps> = ({
  saves,
  onLoadSave,
  onDeleteSave,
  onClose,
}) => {
  const { t } = useI18n();
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 15000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="folder-modal-backdrop" onClick={onClose}>
      <div
        className="help-modal-card saves-modal-card"
        role="dialog"
        aria-modal="true"
        aria-label={t("saves.title")}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="folder-modal-header mb-3">
          <h5 className="mb-0">{t("saves.titleCount", { count: saves.length })}</h5>
          <button
            type="button"
            className="btn btn-sm btn-outline-light ms-2"
            onClick={onClose}
            aria-label={t("saves.close")}
          >
            <i className="fas fa-times" aria-hidden="true" />
          </button>
        </div>

        {saves.length === 0 ? (
          <p className="text-muted mb-0">{t("saves.empty")}</p>
        ) : (
          <div className="saves-list">
            {saves.map((save) => {
              const title = save.isAutosave
                ? t("saves.autosave")
                : save.name.trim() || save.sourceFilename || t("saves.unnamed");
              const origDateStr = save.originalBackupTimestamp
                ? formatBackupDate(save.originalBackupTimestamp)
                : t("saves.unknownDate");
              const relModified = formatRelativeTimeAgo(save.updatedAt, nowMs);

              return (
                <div
                  key={save.id}
                  className={`save-entry-card${save.isAutosave ? " save-entry-autosave" : ""}`}
                >
                  <SavePreviewThumb bytes={save.previewPngBytes} />
                  <div className="save-entry-meta">
                    <div className="save-entry-title-row">
                      <strong className="save-entry-title">{title}</strong>
                      {save.isAutosave && (
                        <span className="save-autosave-badge">{t("saves.autoBadge")}</span>
                      )}
                      <span className={`format-badge format-${save.sourceFormat}`}>
                        {save.sourceFormat === "nova"
                          ? "Nova"
                          : save.sourceFormat === "samsung"
                            ? "Samsung"
                            : "Lawnchair"}
                      </span>
                    </div>
                    <div className="save-entry-sub">
                      <span title={t("saves.sourceFile")}>
                        <i className="fas fa-file-archive me-1" />
                        {save.sourceFilename}
                      </span>
                      {save.donorFilename && (
                        <span title={t("saves.bundledReference")}>
                          <i className="fas fa-layer-group me-1" aria-hidden="true" />
                          {t("saves.refPrefix", { name: save.donorFilename })}
                        </span>
                      )}
                    </div>
                    <div className="save-entry-timestamps">
                      <span>
                        {t("saves.originalBackup")} <strong>{origDateStr}</strong>
                      </span>
                      <span className="save-dot">•</span>
                      <span>
                        {t("saves.modified")} <strong>{relModified}</strong>
                      </span>
                    </div>
                  </div>
                  <div className="save-entry-actions">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => onLoadSave(save)}
                    >
                      {t("saves.load")}
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-danger"
                      onClick={() => onDeleteSave(save.id)}
                      title={t("saves.deleteTitle")}
                      aria-label={t("saves.deleteAria", { name: title })}
                    >
                      <i className="fas fa-trash-alt" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default LoadSaveModal;
