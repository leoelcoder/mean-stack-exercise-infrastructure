import { Construct } from 'constructs';
import * as elbv2 from 'aws-cdk-lib/aws-elasticloadbalancingv2';
import * as ecs from 'aws-cdk-lib/aws-ecs';
import { Vpc } from 'aws-cdk-lib/aws-ec2';

export interface BackendTargetGroupProps {
    readonly vpc: Vpc;
    readonly service: ecs.FargateService;
    readonly containerName: string;
    readonly containerPort: number;
    readonly healthCheckPath?: string;
}

export class WispokEcsTargetGroup extends Construct {
    readonly targetGroup: elbv2.ApplicationTargetGroup;

    constructor(scope: Construct, id: string, props: BackendTargetGroupProps) {
        super(scope, id);
        this.targetGroup = new elbv2.ApplicationTargetGroup(this, 'EcsTargetGroup', {
            vpc: props.vpc,
            port: props.containerPort,
            protocol: elbv2.ApplicationProtocol.HTTP,
            targets: [props.service.loadBalancerTarget({
                containerName: props.containerName,
                containerPort: props.containerPort
            })],
            healthCheck: {
                protocol: elbv2.Protocol.HTTP,
                path: props.healthCheckPath || '/',
                port: String(props.containerPort)
            }
        });
    }
}