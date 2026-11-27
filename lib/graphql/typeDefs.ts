export const typeDefs = /* GraphQL */ `
  enum RegionCode {
    MUMBAI
    BANGALORE
    FRANKFURT
    VIRGINIA
  }

  enum WorkloadKind {
    SERVER
    DATABASE
    SAAS
  }

  enum JobStatus {
    SUCCEEDED
    WARNING
    FAILED
    RUNNING
  }

  enum SlaTier {
    PLATINUM
    GOLD
    SILVER
    BRONZE
  }

  enum Severity {
    CRITICAL
    HIGH
    MEDIUM
    LOW
  }

  enum AnomalyKind {
    ENCRYPTION_SPIKE
    MASS_DELETION
    UNUSUAL_ACCESS
    BACKUP_GAP
    ENTROPY_CHANGE
  }

  enum AnomalyStatus {
    OPEN
    INVESTIGATING
    RESOLVED
  }

  enum SnapshotStatus {
    VERIFIED
    PENDING
    QUARANTINED
  }

  type Region {
    id: RegionCode!
    name: String!
    code: String!
    workloadCount: Int!
    protectedTb: Float!
    successRate: Float!
    openAnomalies: Int!
  }

  type SlaPolicy {
    id: ID!
    tier: SlaTier!
    name: String!
    rpoHours: Int!
    retentionDays: Int!
    frequency: String!
    immutableCopies: Int!
    "Share of workloads on this policy that met their RPO, 0..1."
    compliance: Float!
    workloadCount: Int!
  }

  type Snapshot {
    id: ID!
    workloadId: ID!
    createdAt: String!
    sizeGb: Float!
    immutable: Boolean!
    status: SnapshotStatus!
  }

  type BackupJob {
    id: ID!
    workloadId: ID!
    workloadName: String!
    kind: WorkloadKind!
    region: RegionCode!
    tier: SlaTier!
    status: JobStatus!
    startedAt: String!
    durationSec: Int!
    sizeGb: Float!
  }

  type PageInfo {
    endCursor: String
    hasNextPage: Boolean!
  }

  type BackupJobEdge {
    cursor: String!
    node: BackupJob!
  }

  type BackupJobConnection {
    edges: [BackupJobEdge!]!
    pageInfo: PageInfo!
    totalCount: Int!
  }

  type Anomaly {
    id: ID!
    severity: Severity!
    kind: AnomalyKind!
    status: AnomalyStatus!
    detectedAt: String!
    filesAffected: Int!
    summary: String!
    workload: Workload!
  }

  type Workload {
    id: ID!
    name: String!
    kind: WorkloadKind!
    region: Region!
    owner: String!
    sizeGb: Float!
    sla: SlaPolicy!
    lastBackupAt: String
    lastBackupStatus: JobStatus!
    lastSuccessAt: String
    slaCompliant: Boolean!
    "0..100, higher is worse. Blends 7-day failure rate, open anomalies and RPO breach."
    riskScore: Int!
    failureRate7d: Float!
    snapshots(limit: Int = 14): [Snapshot!]!
    anomalies: [Anomaly!]!
    recentJobs(first: Int = 8, after: String): BackupJobConnection!
  }

  type WorkloadEdge {
    cursor: String!
    node: Workload!
  }

  type WorkloadConnection {
    edges: [WorkloadEdge!]!
    pageInfo: PageInfo!
    totalCount: Int!
  }

  type TrendPoint {
    date: String!
    succeeded: Int!
    warning: Int!
    failed: Int!
    successRate: Float!
  }

  type SeverityCount {
    severity: Severity!
    count: Int!
  }

  type Overview {
    generatedAt: String!
    jobCount: Int!
    successRate: Float!
    successRatePrev: Float!
    protectedTb: Float!
    workloadCount: Int!
    openAnomalies: Int!
    anomaliesBySeverity: [SeverityCount!]!
    trend: [TrendPoint!]!
    atRisk(limit: Int = 5): [Workload!]!
  }

  input JobFilter {
    status: [JobStatus!]
    region: [RegionCode!]
    kind: [WorkloadKind!]
    tier: [SlaTier!]
    sinceDays: Int
    search: String
  }

  input WorkloadFilter {
    region: [RegionCode!]
    kind: [WorkloadKind!]
    search: String
  }

  type Query {
    overview: Overview!
    regions: [Region!]!
    slaPolicies: [SlaPolicy!]!
    workload(id: ID!): Workload
    workloads(first: Int = 25, after: String, filter: WorkloadFilter): WorkloadConnection!
    backupJobs(first: Int = 50, after: String, filter: JobFilter): BackupJobConnection!
    anomalies(status: [AnomalyStatus!], severity: [Severity!]): [Anomaly!]!
  }

  type RunBackupPayload {
    job: BackupJob!
    workload: Workload!
  }

  type Mutation {
    "Queues an on-demand backup. Rejected while a critical anomaly is open on the workload."
    runBackupNow(workloadId: ID!): RunBackupPayload!
  }
`;
