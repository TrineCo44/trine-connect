export type FreelancerLevelStats = {
  completedContracts: number;
  ratingAverage: number;
  reviewCount: number;
  trustScore: number;
  idVerified: boolean;
};

export const FREELANCER_LEVELS = [
  { key: "newSeller", contracts: 0, rating: 0, reviews: 0, trust: 0, verified: false },
  { key: "level1", contracts: 5, rating: 4.5, reviews: 3, trust: 0, verified: false },
  { key: "level2", contracts: 15, rating: 4.7, reviews: 8, trust: 0, verified: false },
  { key: "topRated", contracts: 30, rating: 4.8, reviews: 15, trust: 90, verified: true },
  { key: "trinePro", contracts: 75, rating: 4.9, reviews: 30, trust: 95, verified: true },
] as const;

export function getFreelancerLevelIndex(stats: FreelancerLevelStats) {
  let level = 0;
  for (let i = 1; i < FREELANCER_LEVELS.length; i++) {
    const target = FREELANCER_LEVELS[i];
    if (
      stats.completedContracts >= target.contracts &&
      stats.ratingAverage >= target.rating &&
      stats.reviewCount >= target.reviews &&
      stats.trustScore >= target.trust &&
      (!target.verified || stats.idVerified)
    ) level = i;
  }
  return level;
}
