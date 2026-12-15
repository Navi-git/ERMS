import React from 'react';
import ReportModal from '../common/ReportModal';

export default function ReportJobModal({ isOpen, onClose, jobId, jobTitle }) {
  return (
    <ReportModal
      isOpen={isOpen}
      onClose={onClose}
      targetType="job"
      targetId={jobId}
      targetLabel={jobTitle ? `Job: ${jobTitle}` : `Job #${jobId}`}
    />
  );
}
