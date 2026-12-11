import { GraphSlug } from '@/bcap/apps/Permit/graphSlug.ts';
import { FilingType } from '@/bcap/apps/Permit/filingType.ts';

export interface PermitModule {
    id: string;
    menuLabel: string;
    title: string;
    description: string;
    listItems: string[];
    routeName: string;
    disabled: boolean;
}

const PERMIT_APPLICATION_MODULES: string[] = [
    GraphSlug.BcapServiceRequest,
    GraphSlug.NoticeOfProjectIntent,
    GraphSlug.DocumentSubmission,
];

const MODULES_BY_FILING_TYPE: Record<FilingType, string[]> = {
    [FilingType.PermitApplicationStandard]: PERMIT_APPLICATION_MODULES,
    [FilingType.PermitApplicationEmergency]: PERMIT_APPLICATION_MODULES,
    [FilingType.PermitApplicationMultiProject]: PERMIT_APPLICATION_MODULES,
    [FilingType.ZoneAddition]: PERMIT_APPLICATION_MODULES,
    [FilingType.SiteVisit]: [GraphSlug.SiteVisit],
    [FilingType.DocumentSubmission]: [GraphSlug.DocumentSubmission],
    [FilingType.InformationRequest]: [GraphSlug.InformationRequest],
};

export const graphForModule = (name: string): string | undefined =>
    permitModules.find(
        (mod) =>
            mod.id !== GraphSlug.BcapServiceRequest &&
            name.toLowerCase().includes(mod.menuLabel.toLowerCase()),
    )?.id;

export const modulesForFilingType = (filingType: string): PermitModule[] => {
    const ids =
        MODULES_BY_FILING_TYPE[filingType as FilingType] ??
        PERMIT_APPLICATION_MODULES;
    return permitModules.filter(
        (mod) =>
            mod.id === GraphSlug.BcapServiceRequest || ids.includes(mod.id),
    );
};

export const permitModules: PermitModule[] = [
    {
        id: GraphSlug.BcapServiceRequest,
        menuLabel: 'Service Request Summary',
        title: 'Service Request Summary',
        description:
            'General information regarding the service request and overall project scope.',
        listItems: ['Project Details', 'Applicant Information'],
        routeName: 'baseModule',
        disabled: false,
    },
    {
        id: GraphSlug.NoticeOfProjectIntent,
        menuLabel: 'Notice of Project Intent',
        title: 'Notice of Project Intent module',
        description:
            'Notice submitted to signal the intent to carry out a project under the permit.',
        listItems: [],
        routeName: '',
        disabled: true,
    },
    {
        id: GraphSlug.SiteVisit,
        menuLabel: 'Site Visit',
        title: 'Site Visit module',
        description:
            'Records of site visits conducted under the permit, including observations and follow-up actions.',
        listItems: [],
        routeName: '',
        disabled: true,
    },
    {
        id: GraphSlug.DocumentSubmission,
        menuLabel: 'Document Submission',
        title: 'Document Submission module',
        description: 'Supporting documents submitted against the permit.',
        listItems: [],
        routeName: 'documentSubmission',
        disabled: false,
    },
    {
        id: GraphSlug.InformationRequest,
        menuLabel: 'Information Request',
        title: 'Information Request module',
        description:
            'A request for further information, tracking the response sent back.',
        listItems: [],
        routeName: '',
        disabled: true,
    },
];
