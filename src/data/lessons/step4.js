import readingFiles from './reading-files'
import managingFiles from './managing-files'
import links from './links'
import archives from './archives-and-compression'
import searchingText from './searching-text'
import editingFiles from './editing-files'
import textProcessing from './text-processing'
import usersAndPermissions from './users-and-permissions'
import processes from './processes'
import systemdServices from './systemd-services'
import monitoring from './monitoring-and-performance'
import scheduleJobs from './schedule-jobs'
import packageManagement from './package-management'
import disksAndFilesystem from './disks-and-filesystem'
import shellConfiguration from './shell-configuration'
import networkEssentials from './network-essentials'

// extra lesson data, merged into the course by course.js
export default {
  'reading-files': readingFiles,
  'managing-files': managingFiles,
  links,
  'archives-and-compression': archives,
  'searching-text': searchingText,
  'editing-files': editingFiles,
  'text-processing': textProcessing,
  'users-and-permissions': usersAndPermissions,
  processes,
  'systemd-services': systemdServices,
  'monitoring-and-performance': monitoring,
  'schedule-jobs': scheduleJobs,
  'package-management': packageManagement,
  'disks-and-filesystem': disksAndFilesystem,
  'shell-configuration': shellConfiguration,
  'network-essentials': networkEssentials,
}
