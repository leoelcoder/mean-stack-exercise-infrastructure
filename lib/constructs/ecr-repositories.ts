import { Construct } from 'constructs';
import * as ecr from 'aws-cdk-lib/aws-ecr';
import { RemovalPolicy, Duration } from 'aws-cdk-lib';

export interface WispokEcrRepositoriesProps {
    readonly appName: string;
}

export class WispokEcrRepositories extends Construct {
    public readonly frontendRepo: ecr.Repository;
    public readonly backendRepo: ecr.Repository;

    constructor(scope: Construct, id: string, props: WispokEcrRepositoriesProps) {
        super(scope, id);

        const { appName } = props;

        this.frontendRepo = new ecr.Repository(this, 'FrontendRepo', {
            repositoryName: `${appName}-frontend`,
            removalPolicy: RemovalPolicy.DESTROY,
            imageScanOnPush: true,
            encryption: ecr.RepositoryEncryption.AES_256,
        });

        this.backendRepo = new ecr.Repository(this, 'BackendRepo', {
            repositoryName: `${appName}-backend`,
            removalPolicy: RemovalPolicy.DESTROY,
            imageScanOnPush: true,
            encryption: ecr.RepositoryEncryption.AES_256,
        });

        this.addLifecyclePolicy(this.frontendRepo);
        this.addLifecyclePolicy(this.backendRepo);

    }

    private addLifecyclePolicy(repo: ecr.Repository) {
        repo.addLifecycleRule({
            maxImageCount: 10,
            description: 'Keep the last 10 images',
        });

        repo.addLifecycleRule({
            tagStatus: ecr.TagStatus.UNTAGGED,
            maxImageAge: Duration.days(7),
            description: 'Delete untagged images',
        });
    }
}