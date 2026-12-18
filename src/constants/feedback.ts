import {
	Bug,
	DiscordLogo,
	GitPullRequest,
	Lightbulb,
	Newspaper,
} from "@phosphor-icons/react";
import circleCiDarkLogo from "../assets/sponsors/circleci-dark.svg";
import circleCiLightLogo from "../assets/sponsors/circleci-light.svg";
import codacyDarkLogo from "../assets/sponsors/codacy-dark.svg";
import codacyLightLogo from "../assets/sponsors/codacy-light.svg";
import codeSceneDarkLogo from "../assets/sponsors/codescene-dark.svg";
import codeSceneLightLogo from "../assets/sponsors/codescene-light.svg";
import unblockedDarkLogo from "../assets/sponsors/unblocked-dark.svg";
import unblockedLightLogo from "../assets/sponsors/unblocked-light.svg";
import type { TranslationKey } from "../lib/i18n";

const CONTRIBUTION_LINK_UTM =
	"utm_source=tolaria&utm_medium=app&utm_campaign=refactoring";

function withContributionUtm(url: string): string {
	return `${url}?${CONTRIBUTION_LINK_UTM}`;
}

export const REFACTORING_HOME_URL = withContributionUtm(
	"https://refactoring.fm/",
);
export const CODACY_HOME_URL = withContributionUtm(
	"https://codacy.com/tolaria",
);
export const CODESCENE_HOME_URL = withContributionUtm("https://codescene.com/");
export const CIRCLECI_HOME_URL = withContributionUtm("https://circleci.com/");
export const UNBLOCKED_HOME_URL = withContributionUtm(
	"https://getunblocked.com/",
);
export const TOLARIA_DEVELOPMENT_ARTICLE_URL =
	"https://refactoring.fm/p/introducing-the-tolaria-alliance";
export const TOLARIA_DOCS_URL = "https://refactoringhq.github.io/tolaria/";
export const TOLARIA_FIRST_LAUNCH_DOCS_URL = `${TOLARIA_DOCS_URL}start/first-launch`;
export const TOLARIA_PRODUCT_BOARD_URL = "https://tolaria.canny.io/";
export const TOLARIA_DISCORD_INVITE_URL = "https://discord.gg/tRBC2u428B";
export const TOLARIA_GITHUB_CONTRIBUTING_URL =
	"https://github.com/refactoringhq/tolaria/blob/main/CONTRIBUTING.md";
export const TOLARIA_GITHUB_ISSUES_URL =
	"https://github.com/refactoringhq/tolaria/issues";
export const TOLARIA_GITHUB_PULL_REQUESTS_URL =
	"https://github.com/refactoringhq/tolaria/pulls";

export type ContributionTone = "blue" | "green" | "yellow" | "purple" | "red";
export type ContributionIcon = typeof Lightbulb;

export interface ContributionLink {
	ctaLabelKey: TranslationKey;
	labelKey: TranslationKey;
	url: string;
}

export interface ContributionPath extends ContributionLink {
	titleKey: TranslationKey;
	descriptionKey: TranslationKey;
	icon: ContributionIcon;
	tone: ContributionTone;
	secondaryLink?: ContributionLink;
}

export interface SponsorLogo {
	name: string;
	url: string;
	tooltipKey: TranslationKey;
	darkLogo: string;
	lightLogo: string;
}

export interface ContributionTextLink {
	textKey: TranslationKey;
	labelKey: TranslationKey;
	url: string;
}

export const NEWSLETTER_PATH = {
	titleKey: "feedback.newsletter.title",
	descriptionKey: "feedback.newsletter.description",
	ctaLabelKey: "feedback.newsletter.cta",
	labelKey: "feedback.newsletter.linkLabel",
	url: REFACTORING_HOME_URL,
	icon: Newspaper,
	tone: "blue",
} satisfies ContributionPath;

export const SPONSOR_LOGOS = [
	{
		name: "Codacy",
		url: CODACY_HOME_URL,
		tooltipKey: "feedback.sponsors.codacyTooltip",
		darkLogo: codacyDarkLogo,
		lightLogo: codacyLightLogo,
	},
	{
		name: "CodeScene",
		url: CODESCENE_HOME_URL,
		tooltipKey: "feedback.sponsors.codeSceneTooltip",
		darkLogo: codeSceneDarkLogo,
		lightLogo: codeSceneLightLogo,
	},
	{
		name: "CircleCI",
		url: CIRCLECI_HOME_URL,
		tooltipKey: "feedback.sponsors.circleCiTooltip",
		darkLogo: circleCiDarkLogo,
		lightLogo: circleCiLightLogo,
	},
	{
		name: "Unblocked",
		url: UNBLOCKED_HOME_URL,
		tooltipKey: "feedback.sponsors.unblockedTooltip",
		darkLogo: unblockedDarkLogo,
		lightLogo: unblockedLightLogo,
	},
] satisfies SponsorLogo[];

export const SPONSOR_DEVELOPMENT_ARTICLE_LINK = {
	textKey: "feedback.sponsors.developmentLinkText",
	labelKey: "feedback.sponsors.developmentLinkLabel",
	url: TOLARIA_DEVELOPMENT_ARTICLE_URL,
} satisfies ContributionTextLink;

export const CONTRIBUTION_PATHS = [
	{
		titleKey: "feedback.featureRequests.title",
		descriptionKey: "feedback.featureRequests.description",
		ctaLabelKey: "feedback.featureRequests.cta",
		labelKey: "feedback.featureRequests.linkLabel",
		url: TOLARIA_PRODUCT_BOARD_URL,
		icon: Lightbulb,
		tone: "green",
	},
	{
		titleKey: "feedback.community.title",
		descriptionKey: "feedback.community.description",
		ctaLabelKey: "feedback.community.cta",
		labelKey: "feedback.community.linkLabel",
		url: TOLARIA_DISCORD_INVITE_URL,
		icon: DiscordLogo,
		tone: "purple",
	},
	{
		titleKey: "feedback.contributeCode.title",
		descriptionKey: "feedback.contributeCode.description",
		ctaLabelKey: "feedback.contributeCode.cta",
		labelKey: "feedback.contributeCode.linkLabel",
		url: TOLARIA_GITHUB_PULL_REQUESTS_URL,
		icon: GitPullRequest,
		tone: "yellow",
		secondaryLink: {
			ctaLabelKey: "feedback.contributingGuide.cta",
			labelKey: "feedback.contributingGuide.linkLabel",
			url: TOLARIA_GITHUB_CONTRIBUTING_URL,
		},
	},
] satisfies ContributionPath[];

export const BUG_REPORT_PATH = {
	titleKey: "feedback.reportBug.title",
	descriptionKey: "feedback.reportBug.description",
	ctaLabelKey: "feedback.reportBug.cta",
	labelKey: "feedback.reportBug.linkLabel",
	url: TOLARIA_GITHUB_ISSUES_URL,
	icon: Bug,
	tone: "red",
} satisfies ContributionPath;
