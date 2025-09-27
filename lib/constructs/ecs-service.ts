import { Construct } from 'constructs';
import * as ecs  from 'aws-cdk-lib/aws-ecs';
import * as iam from "aws-cdk-lib/aws-iam";
import * as sm from "aws-cdk-lib/aws-secretsmanager";
import { Protocol} from "aws-cdk-lib/aws-ecs";
import { SubnetSelection } from "aws-cdk-lib/aws-ec2";
import { DnsRecordType } from 'aws-cdk-lib/aws-servicediscovery';


interface EcsEnvironment {
   [key: string]: string
}

interface EcsVolumes {
    name: string;
    fileSystemId: string
    mountPoint: string
}

export interface WispokEcsServiceProps {
    readonly cluster: ecs.Cluster;
    readonly name: string;
    readonly image: string;
    readonly containerName: string;
    readonly subnets: SubnetSelection;
    readonly cpu?: number;
    readonly mem?: number;
    readonly secretName?: string;
    readonly secretVarNames?: string[];
    readonly volumes?: EcsVolumes[];
    readonly port?: number;
    readonly taskCount?: number;
    readonly localDns?: string;
    readonly env?: EcsEnvironment;
}

interface WispokEcsServiceDefaults {
    cpu: number;
    mem: number;
    secretName: string;
    secretVarNames: string[];
    volumes: EcsVolumes[];
    port: number;
    taskCount: number;
    localDns: string;
}

export class WispokEcsService extends Construct {
    readonly fargateService: ecs.FargateService

    constructor(scope: Construct, id: string, props: WispokEcsServiceProps) {
        super(scope, id);
        const defaults: WispokEcsServiceDefaults = {
            cpu: 256,
            mem: 512,
            secretName: '',
            secretVarNames: [],
            volumes: [],
            port: 80,
            taskCount: 0,
            localDns: ''
        };

        const resolvedProps = {
            ...defaults,
            ...props
        };

        const taskDefinition = new ecs.FargateTaskDefinition(this, `${resolvedProps.name}TaskDefinition`, {
            cpu: Number(resolvedProps.cpu) || 256,
            memoryLimitMiB: resolvedProps.mem || 512,
            volumes: this.get_volumes(resolvedProps.volumes),
        });

        taskDefinition.addToExecutionRolePolicy(new iam.PolicyStatement({
            actions: [
                "ecr:GetAuthorizationToken",
                "ecr:BatchGetImage",
                "ecr:GetDownloadUrlForLayer",
                "logs:CreateLogStream",
                "logs:PutLogEvents",
                "secretsmanager:GetSecretValue",
                "ssm:GetParameters",
                "kms:Decrypt"
            ],
            resources: ["*"]
        }));
        taskDefinition.addToTaskRolePolicy(new iam.PolicyStatement({
            effect: iam.Effect.ALLOW,
            actions: [
                "ecs:ExecuteCommand",
                "ssmmessages:CreateControlChannel",
                "ssmmessages:CreateDataChannel",
                "ssmmessages:OpenControlChannel",
                "ssmmessages:OpenDataChannel"
            ],
            resources: ["*"]
        }));

        const container = taskDefinition.addContainer(resolvedProps.containerName, {
            image: ecs.ContainerImage.fromRegistry(resolvedProps.image),
            portMappings: [
                { containerPort: resolvedProps.port, protocol: Protocol.TCP}
            ],
            logging: ecs.LogDriver.awsLogs({ streamPrefix: props.containerName }),
            secrets: this.get_secrets(resolvedProps.secretName, resolvedProps.secretVarNames),
        });

        if (resolvedProps.volumes && resolvedProps.volumes.length > 0){
            for (const volume of resolvedProps.volumes){
                container.addMountPoints({
                    containerPath: volume.mountPoint,
                    sourceVolume: volume.name,
                    readOnly: false
                })
            }
        }

        const baseServiceProps = {
            cluster: resolvedProps.cluster,
            taskDefinition: taskDefinition,
            desiredCount: resolvedProps.taskCount || 0,
            platformVersion: ecs.FargatePlatformVersion.LATEST,
            assignPublicIp: false,
            vpcSubnets: resolvedProps.subnets,
            serviceName: resolvedProps.name,
        };


        if (resolvedProps.localDns && resolvedProps.localDns.trim() !== '') {
            this.fargateService = new ecs.FargateService(this, `${resolvedProps.name}Service`, {
                ...baseServiceProps,
                cloudMapOptions: {
                    name: resolvedProps.localDns,
                    dnsRecordType: DnsRecordType.A
                }
            });
        } else {
            this.fargateService = new ecs.FargateService(this, `${resolvedProps.name}Service`, baseServiceProps);
        }
    }

    private get_volumes(volumes: EcsVolumes[]):ecs.Volume[]{
        if (!volumes || volumes.length === 0) {
            return [];
        }
        return volumes.map((volume, index): ecs.Volume => {
            return {
                name: volume.name,
                efsVolumeConfiguration: {
                    fileSystemId: volume.fileSystemId,
                    transitEncryption: 'ENABLED',
                    rootDirectory: volume.mountPoint || '/',
                },
            }; 
        });
    }

    private get_secrets(secret_name:string, secret_var_names:string[]){
        
        const attrs: { [key: string]: ecs.Secret } = {};

        if (!secret_name || secret_name.trim() === '') {
            return attrs;
        }

        const secret = sm.Secret.fromSecretNameV2(this, `Secret-${secret_name}`, secret_name);
        
        for (const secret_name of secret_var_names) {
            attrs[secret_name] = ecs.Secret.fromSecretsManager(secret, secret_name);
        }
        return attrs;
    }
}