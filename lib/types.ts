export type Category = {
  id: number;
  name: string;
  slug: string;
  icon: string;
  description: string;
  sortOrder: number;
};

export type SoftwareStatus = "draft" | "published" | "hidden";
export type TargetKind = "url" | "command";

export type PublicDownloadLink = {
  id: number;
  label: string;
  type: string;
  targetKind: TargetKind;
  href?: string;
  command?: string;
  isPrimary: boolean;
};

export type AdminDownloadLink = {
  id: number;
  label: string;
  type: string;
  targetKind: TargetKind;
  targetUrl: string;
  alistPath?: string;
  storageType?: string;
  isSigned: boolean;
  signExpire: number;
  isPrimary: boolean;
  isActive: boolean;
  lastCheckedAt?: string;
  lastStatus?: string;
  failCount: number;
  remark?: string;
};

export type PublicSoftware = {
  id: number;
  name: string;
  slug: string;
  icon: string;
  iconColor: string;
  category: Category;
  system: string;
  license: string;
  rating: number;
  shortDesc: string;
  notice?: string;
  isRecommended: boolean;
  isHot: boolean;
  sortOrder: number;
  status: SoftwareStatus;
  tags: string[];
  updatedAt: string;
  downloadCount: number;
  isDatabaseBacked?: boolean;
  primaryDownloadLink?: AdminDownloadLink;
  downloadLinks?: PublicDownloadLink[];
  alternatives?: Pick<PublicSoftware, "name" | "slug" | "icon" | "iconColor">[];
};

export type DownloadTarget = {
  id: number;
  softwareId: number;
  softwareSlug: string;
  label: string;
  target: string;
  targetKind: TargetKind;
  isActive: boolean;
};
